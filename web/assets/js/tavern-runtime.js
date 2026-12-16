(function (root) {
    'use strict';

    const INIT_MODE = 'tavern-initvar';
    const isRecord = value => Object.prototype.toString.call(value) === '[object Object]';
    const unsafeKey = key => ['__proto__', 'prototype', 'constructor'].includes(key);
    const clone = value => JSON.parse(JSON.stringify(value));
    const getMode = character => ['rphub', 'tavern'].includes(character?.cardRuntimeMode)
        ? character.cardRuntimeMode : character?.sillyTavernCard ? 'tavern' : 'rphub';

    const assertVariableTree = (value, ancestors = new Set(), budget = { nodes: 20000 }) => {
        if (--budget.nodes < 0 || ancestors.size > 48 || ancestors.has(value)) throw new Error('变量结构过大或存在循环引用');
        if (value === null || ['boolean', 'string'].includes(typeof value) || Number.isFinite(value)) return;
        if (!isRecord(value) && !Array.isArray(value)) throw new Error('变量值必须使用 JSON 类型');
        ancestors.add(value);
        for (const [key, child] of Object.entries(value)) {
            if (unsafeKey(key)) throw new Error('不支持此变量键');
            assertVariableTree(child, ancestors, budget);
        }
        ancestors.delete(value);
    };

    const readInitialVariables = entries => {
        const entry = entries?.find(item => /^\s*\[initvar\]/i.test(item?.comment || ''));
        const source = String(entry?.content || '').trim()
            .replace(/^\x60\x60\x60(?:ya?ml|json)?[^\S\r\n]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i, '$1');
        if (!source || source.length > 262144) return null;
        try {
            const state = root.jsyaml.load(source, { schema: root.jsyaml.JSON_SCHEMA, maxDepth: 48 });
            if (!isRecord(state)) return null;
            assertVariableTree(state);
            return clone(state);
        } catch (error) {
            console.warn('酒馆初始变量未加载:', String(error.reason || error.message).split('\n')[0]);
            return null;
        }
    };

    const describeVariableMaps = (value, path = '') => Object.entries(value).flatMap(([key, child]) => {
        if (!isRecord(child)) return [];
        const childPath = path ? path + '.' + key : key;
        return Object.keys(child).length ? describeVariableMaps(child, childPath) : [childPath + '.{id}'];
    });

    const createInitialTemplate = entries => {
        const state = readInitialVariables(entries);
        if (!state) return null;
        return {
            id: INIT_MODE, name: '酒馆初始变量', scope: 'character', updateMode: INIT_MODE,
            initialVariableState: state, variableSchema: describeVariableMaps(state).join('\n')
        };
    };

    const isInitialTemplate = template => template?.updateMode === INIT_MODE;

    const cloneVariables = value => {
        if (!isRecord(value)) throw new TypeError('酒馆变量必须是对象');
        assertVariableTree(value);
        return clone(value);
    };

    const mergeVariables = (existing, patch) => {
        const merge = (target, source) => {
            for (const [key, value] of Object.entries(source)) {
                if (isRecord(value) && isRecord(target[key])) merge(target[key], value);
                else target[key] = value;
            }
            return target;
        };
        return merge(cloneVariables(existing), cloneVariables(patch));
    };

    const getOpeningModule = character => {
        const scripts = character?.cardExtensions?.tavern_helper?.scripts;
        if (getMode(character) !== 'tavern' || !Array.isArray(scripts)) return null;
        return scripts.find(script => script?.id === 'fc-v31-master-engine' && script.type === 'script'
            && script.enabled === true && typeof script.content === 'string' && script.content.length < 1000000) || null;
    };

    // Standalone module from the original 禁果契约 V7.1.6 card. Imported add-ons and remote MVU modules stay data.
    const verifyOpeningModule = async source => {
        if (!root.crypto?.subtle) return false;
        const digest = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
        const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        return hex === 'a55d2421f55ccb0c2ce5d47f7a3e8f444f3fd941a6bd7df5d1aabbc94907c28d';
    };

    const getMessageVariables = message => {
        const variables = message?.sillyTavern?.variables;
        return (Array.isArray(variables) ? variables[message.replyIndex ?? 0] : variables) || {};
    };

    const setMessageVariables = (message, variables) => {
        const current = message.sillyTavern?.variables;
        const byReply = Array.isArray(current) ? [...current] : [current];
        byReply[message.replyIndex ?? 0] = variables;
        message.sillyTavern = { ...message.sillyTavern, variables: byReply };
    };

    const findMessageVariables = (history, end = history.length) => {
        for (let index = end - 1; index >= 0; index--) {
            const variables = getMessageVariables(history[index]);
            if (isRecord(variables.stat_data)) return variables;
        }
        return {};
    };

    const expandVariableMacros = (text, chatVariables, messageVariables) => text.replace(
        /\{\{\s*(getvar|format_message_variable)::([^{}]+?)\s*\}\}/gi, (match, macro, name) => {
            const variables = macro.toLowerCase() === 'getvar' ? chatVariables : messageVariables;
            if (!Object.hasOwn(variables, name.trim())) return '';
            const value = variables[name.trim()];
            return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
        }
    );

    const readVariablePatch = content => {
        const source = String(content || '');
        const start = root.RPHubCardUtils.findLastUnprotectedMatch(source, /<UpdateVariable\b[^>]*>/i, { includeTavernUpdates: true });
        if (!start) return null;
        const block = source.slice(start.index).match(/^<UpdateVariable\b[^>]*>([\s\S]*?)<\/UpdateVariable>\s*$/i);
        const patch = block?.[1].match(/<JSONPatch\s*>([\s\S]*?)<\/JSONPatch>/i)?.[1];
        if (!patch) return null;
        if (patch.length > 131072) throw new Error('变量更新块过大');
        const operations = JSON.parse(patch.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, ''));
        if (!Array.isArray(operations) || operations.length > 500) throw new Error('变量更新块必须是操作数组');
        assertVariableTree(operations);
        return operations;
    };

    const isArrayIndex = key => /^(?:0|[1-9]\d*)$/.test(key) && Number.isSafeInteger(Number(key));
    const applyVariablePatch = (state, operations) => {
        const updated = clone(state);
        for (const { op, path, value } of operations) {
            if (typeof path !== 'string' || !path.startsWith('/') || /~(?![01])/u.test(path)) throw new Error('无效变量路径');
            const keys = path.slice(1).split('/').map(key => key.replace(/~1/g, '/').replace(/~0/g, '~'));
            if (keys.some(key => unsafeKey(key) || !key) || keys.length > 48 || !Object.hasOwn(updated, keys[0])) {
                throw new Error('变量路径未在初始状态中定义');
            }
            const key = keys.pop();
            let parent = updated;
            for (const segment of keys) {
                if (Array.isArray(parent) && !isArrayIndex(segment)) throw new Error('无效数组位置');
                if (!Object.hasOwn(parent, segment) && op === 'insert' && isRecord(parent)) parent[segment] = {};
                if (!Object.hasOwn(parent, segment)) throw new Error('变量路径不存在');
                parent = parent[segment];
                if (!parent || typeof parent !== 'object') throw new Error('变量路径不存在');
            }
            if (Array.isArray(parent) && !(key === '-' && op === 'add') && !isArrayIndex(key)) throw new Error('无效数组位置');
            const exists = Object.hasOwn(parent, key);
            if (op === 'delta') {
                if (!exists || !Number.isFinite(parent[key]) || !Number.isFinite(value)
                    || !Number.isFinite(parent[key] + value)) throw new Error('delta 需要已有数字变量和有效变化量');
                parent[key] += value;
                continue;
            }
            if (!['add', 'insert', 'replace', 'remove'].includes(op) || (op !== 'remove' && value === undefined)) {
                throw new Error('不支持此变量更新操作');
            }
            if ((op === 'replace' || op === 'remove') && !exists) throw new Error('变量路径不存在');
            if (Array.isArray(parent)) {
                const index = key === '-' ? parent.length : Number(key);
                if (index > parent.length) throw new Error('无效数组位置');
                if (op === 'remove') parent.splice(index, 1);
                else if (op === 'add') parent.splice(index, 0, clone(value));
                else parent[index] = clone(value);
            } else if (op === 'remove') delete parent[key];
            else parent[key] = clone(value);
        }
        assertVariableTree(updated);
        return updated;
    };

    const parseOpeningAction = input => String(input || '').match(/^\/send\s+([\s\S]+?)\s*\|\s*\/trigger\s*$/i)?.[1].trim() || '';

    root.RPHubTavernRuntime = Object.freeze({
        applyVariablePatch, cloneVariables, createInitialTemplate, expandVariableMacros, findMessageVariables, getMessageVariables,
        getMode, getOpeningModule, isInitialTemplate, mergeVariables, parseOpeningAction, readVariablePatch, setMessageVariables, verifyOpeningModule
    });
})(window);
