'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { crc32, deflateSync } = require('node:zlib');

const source = file => fs.readFileSync(path.join(__dirname, '../web/assets/js', file), 'utf8');
function loadParser(native) {
    const context = vm.createContext({
        atob, btoa, Uint8Array, ArrayBuffer, TextDecoder, TextEncoder, Blob,
        RPHubBuiltinContent: { imageStyleArtists: [] }
    });
    context.window = context;
    if (native) context.DecompressionStream = DecompressionStream;
    else {
        const codec = source('data-services.js').split('// RP-Hub data services:')[0];
        vm.runInContext(codec, context, { filename: 'data-services.js' });
        assert.ok(context.RPLarge);
    }
    vm.runInContext(source('core-utils.js'), context, { filename: 'core-utils.js' });
    return context.RPHubCardUtils;
}

function chunk(type, ...parts) {
    const body = Buffer.concat([Buffer.from(type), ...parts]);
    const result = Buffer.alloc(body.length + 8);
    result.writeUInt32BE(body.length - 4);
    body.copy(result, 4);
    result.writeUInt32BE(crc32(body), result.length - 4);
    return result;
}

// One grayscale pixel with a filter byte. All metadata, including malformed zlib, has a valid PNG CRC.
const png = (...chunks) => Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.from('00000001000000010800000000', 'hex')),
    ...chunks, chunk('IDAT', deflateSync(Buffer.alloc(2))), chunk('IEND')
]);
const ztxt = (key, compressed) => chunk('zTXt', Buffer.from(key + '\0\0'), compressed);
const itxt = (key, bytes, compressed) => chunk('iTXt', Buffer.from(key + '\0'), Buffer.from([+compressed, 0]),
    Buffer.from('zh-CN\0角色卡\0'), compressed ? deflateSync(bytes) : bytes);

async function check(native) {
    const { parsePngCharacterData, readPngCharacterData } = loadParser(native);
    for (const key of ['chara', 'ccv3']) {
        const card = { spec: key === 'chara' ? 'chara_card_v2' : 'chara_card_v3',
            data: { name: '测试角色', first_mes: '你好，{{user}}！🌙', description: '星光'.repeat(4000) } };
        const raw = Buffer.from(JSON.stringify(card));
        const base64 = Buffer.from(raw.toString('base64'));
        const plain = chunk('tEXt', Buffer.from(key + '\0'), base64);
        const unrelated = ztxt('Comment', deflateSync(JSON.stringify({ ...card, data: { name: '图片说明' } })));
        const broken = ztxt(key, Buffer.from([0x78, 0x9c, 0xff]));
        const badChecksum = deflateSync(raw);
        badChecksum[badChecksum.length - 1] ^= 1;
        const expectCard = async image => {
            const { data } = await readPngCharacterData(image);
            assert.deepEqual(structuredClone(data), card);
        };
        for (const text of [plain, itxt(key, raw, false)]) {
            assert.deepEqual(structuredClone(parsePngCharacterData(png(text)).data), card);
            await expectCard(png(text));
        }
        for (const bytes of [raw, base64]) {
            await expectCard(Uint8Array.from(png(ztxt(key, deflateSync(bytes)))).buffer);
            await expectCard(png(unrelated, itxt(key, bytes, true)));
        }
        // Force multiple input chunks in the WebView fallback, including a split UTF-8 character.
        await expectCard(png(ztxt(key, deflateSync(raw, { level: 0 }))));
        await assert.rejects(readPngCharacterData(png(broken)), /压缩/);
        await assert.rejects(readPngCharacterData(png(ztxt(key, badChecksum))), /压缩/);
        await assert.rejects(readPngCharacterData(png(unrelated)), /没有找到角色卡/);
        const older = ztxt(key, deflateSync('{"name":"旧版"}'));
        for (const image of [png(older, plain), png(plain, older), png(broken, plain)]) await expectCard(image);
    }
}

(async () => {
    await check(true);
    await check(false);
    console.log('PNG character import passed with DecompressionStream and RPLarge');
})().catch(error => { console.error(error); process.exitCode = 1; });
