// Only bespoke packs pin a layout. General-purpose skins share a user preference.
window.RPLayoutCatalog = Object.freeze([
    { id: 'classic', name: '经典', icon: 'PanelsTopLeft', hint: '全局菜单，设置按页签分类。' },
    { id: 'modern', name: '玥玥同款', icon: 'Grid2X2', hint: '聊天快捷菜单，管理页使用底部导航。' },
    { id: 'reader', name: '沉浸阅读', icon: 'BookOpen', hint: '正文宽排，轻触输入栏左侧按钮展开工具。' }
]);

function studioPack(id, name, subtitle, day, night) {
    const variant = (mode, [background, accent]) => ({
        skin: id, preview: { background, accent, image: 'assets/themes/studio/' + id + '-' + mode + '.webp' }
    });
    return { id, name, subtitle, category: '常驻', mascots: false, studio: true,
        variants: { day: variant('day', day), night: variant('night', night) } };
}
window.RPThemeCatalog = Object.freeze([
    {
        id: 'classic', name: '经典皮肤', subtitle: '简洁原色', category: '常驻', mascots: false,
        variants: {
            day: { skin: 'classic',
                preview: { background: '#f9fafb', accent: '#6366f1' } },
            night: { skin: 'classic',
                preview: { background: '#16161a', accent: '#818cf8' } }
        }
    },
    {
        id: 'dieqi', name: '蝶栖 · 木刻墨蝶', subtitle: '木刻蝶印 · 三色可选', category: '常驻', mascots: false,
        inks: [
            { id: 'songyan', name: '松烟原拓', accent: '#313533', day: '#efefea', night: '#242725', nightAccent: '#e3dfd1' },
            { id: 'cinnabar', name: '朱砂残拓', accent: '#983f36', day: '#f1eadf', night: '#292321', nightAccent: '#d99384' },
            { id: 'bamboo', name: '青灰素拓', accent: '#596a55', day: '#ebede5', night: '#222a24', nightAccent: '#c0cbb5' }
        ],
        variants: {
            day: { skin: 'dieqi' },
            night: { skin: 'dieqi' }
        }
    },
    studioPack('ink', '云岫', '青绿山水 · 朱印', ['#f7f3e7','#305c54'], ['#192728','#bedcca']),
    studioPack('space', '深空电台', '星环 · 信号波形', ['#e9f1fa','#1f5797'], ['#0a1429','#7cdcec']),
    studioPack('stage', '绯幕', '丝绒 · 金线', ['#fbf0df','#86332b'], ['#241319','#e9c185']),
    studioPack('summer', '晴岛日记', '像素海岸 · 灯塔', ['#fff8e5','#155976'], ['#172641','#b6ebea']),
    {
        id: 'chenyue', name: '玥玥经典皮肤', subtitle: '白昼手账 · 夜蔷薇', category: '常驻', fixedLayout: 'modern', mascots: true,
        variants: {
            day: { skin: 'chenyue', assets: 'assets/images/chenyue/', navigation: 'assets/images/navigation/', announcement: 'assets/images/announcements/secretary.webp',
                preview: { background: '#f4f1f7', accent: '#8e4e60', image: 'assets/images/chenyue/welcome.webp' } },
            night: { skin: 'vampire', assets: 'assets/themes/vampire/', navigation: 'assets/themes/vampire/nav-', navigationNightArt: true, css: 'assets/themes/vampire/theme.css', announcement: 'assets/images/announcements/secretary.webp',
                preview: { background: '#21191f', accent: '#e7acbb', image: 'assets/themes/vampire/welcome.webp' } }
        }
    },
    {
        id: 'winter', name: '冬至皮肤', subtitle: '玥玥 · 冬至小暖屋', category: '季节', fixedLayout: 'modern', mascots: true,
        variants: {
            day: {
                skin: 'winter', assets: 'assets/themes/winter/assets/webp/mascots/', update: 'assets/themes/winter/assets/webp/mascots/welcome.webp',
                navigation: 'assets/images/navigation/', css: 'assets/themes/winter/theme.css',
                overrides: {
                    'title-label': 'assets/themes/winter/assets/webp/ui/title-label.webp',
                    'button-paper': 'assets/themes/winter/assets/webp/ui/dialog-panel.webp',
                    'album-corner-moon': 'assets/themes/winter/assets/webp/ui/album-corner-moon.webp',
                    'album-corner-leaf': 'assets/themes/winter/assets/webp/ui/album-corner-leaf.webp',
                    close: 'assets/themes/winter/assets/webp/ui/close.webp'
                },
                preview: { background: '#edf2f2', accent: '#963d49', image: 'assets/themes/winter/assets/webp/mascots/welcome.webp' }
            },
            night: {
                skin: 'winter', assets: 'assets/themes/winter/assets/webp/mascots/', update: 'assets/themes/winter/assets/webp/mascots/welcome.webp',
                navigation: 'assets/images/navigation/', css: 'assets/themes/winter/theme.css',
                overrides: {
                    'title-label': 'assets/themes/winter/assets/webp/ui/title-label-night.webp',
                    'button-paper': 'assets/themes/winter/assets/webp/ui/dialog-panel-night.webp',
                    'album-corner-moon': 'assets/themes/winter/assets/webp/ui/album-corner-moon-night.webp',
                    'album-corner-leaf': 'assets/themes/winter/assets/webp/ui/album-corner-leaf-night.webp',
                    close: 'assets/themes/winter/assets/webp/ui/close-night.webp'
                },
                preview: { background: '#252a2c', accent: '#f0a7ac', image: 'assets/themes/winter/assets/webp/mascots/welcome.webp' }
            }
        }
    }
]);
