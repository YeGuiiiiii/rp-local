// 手机上的系统 WebView 可能停在 85～96，缺下面几个函数。软件和酒馆环境都用到，没有时补上；新内核里这段什么都不做。
(() => {
    'use strict';
    const add = (target, name, value) => { if (!(name in target)) Object.defineProperty(target, name, { configurable: true, writable: true, value }); };
    const at = function (index) { const place = Math.trunc(index) || 0; return this[place < 0 ? this.length + place : place]; };
    add(Array.prototype, 'at', at);
    add(String.prototype, 'at', at);
    add(Array.prototype, 'findLast', function (test, self) { for (let index = this.length - 1; index >= 0; index--) if (test.call(self, this[index], index, this)) return this[index]; return undefined; });
    add(Array.prototype, 'findLastIndex', function (test, self) { for (let index = this.length - 1; index >= 0; index--) if (test.call(self, this[index], index, this)) return index; return -1; });
    add(Object, 'hasOwn', (target, name) => Object.prototype.hasOwnProperty.call(target, name));
})();
