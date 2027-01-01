// 录标准答案和测试共用：只留排版的结构。类名去掉酒馆加的前缀，样式和与排版无关的属性不比。在页面里运行。
module.exports = html => {
    const box = document.createElement('template');
    box.innerHTML = html;
    for (const node of box.content.querySelectorAll('style')) node.remove();
    for (const node of box.content.querySelectorAll('*')) {
        const kept = [...node.attributes].map(({ name, value }) => [name, name === 'class' ? value.split(/\s+/).filter(Boolean).map(item => item.replace(/^custom-/, '')).sort().join(' ') : value])
            .filter(([name, value]) => name === 'class' ? value : /^(?:href|src|alt|color|width|height|align|start)$/.test(name)).sort(([a], [b]) => a < b ? -1 : 1);
        for (const { name } of [...node.attributes]) node.removeAttribute(name);
        for (const [name, value] of kept) node.setAttribute(name, value);
    }
    return box.innerHTML.trim();
};
