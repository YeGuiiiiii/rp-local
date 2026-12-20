const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const sourceRoot = path.resolve(__dirname, '..');
const sourceWeb = path.join(sourceRoot, 'web');
const stageRoot = path.resolve(process.argv[2] || '');
const stageWeb = path.join(stageRoot, 'web');
if (!process.argv[2] || !fs.existsSync(path.join(stageWeb, 'review.html'))
    || !fs.existsSync(path.join(stageWeb, 'review', 'index.html'))) {
    throw new Error('Pass an S staging root containing web/review.html and web/review/index.html.');
}
if (path.resolve(stageWeb) === path.resolve(sourceWeb)) throw new Error('The S staging directory must be separate from the source web directory.');
const sVersionMarker = readText(path.join(stageWeb, 'index.html')).text.match(
    /window\.RP_LOCAL_VERSION\s*=\s*'[^']+'\s*;\s*window\.RP_LOCAL_RELEASE\s*=\s*\d+\s*;/
);
if (!sVersionMarker) throw new Error('S edition version marker is missing from the staged index.html.');

function readText(file) {
    const raw = fs.readFileSync(file, 'utf8');
    return { file, eol: raw.includes('\r\n') ? '\r\n' : '\n', text: raw.replace(/\r\n/g, '\n') };
}

function writeText(record) {
    fs.writeFileSync(record.file, record.text.replace(/\n/g, record.eol), 'utf8');
}

function replaceOne(text, expression, replacement, label) {
    const matches = text.match(expression) || [];
    if (matches.length !== 1) throw new Error(label + ': expected one match, found ' + matches.length);
    return text.replace(expression, replacement);
}

function copySharedTree(from, to) {
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        const source = path.join(from, entry.name);
        const target = path.join(to, entry.name);
        if (entry.isDirectory()) {
            fs.mkdirSync(target, { recursive: true });
            copySharedTree(source, target);
        } else if (entry.isFile()) {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.copyFileSync(source, target);
        }
    }
}
copySharedTree(sourceWeb, stageWeb);
const stagedIndex = readText(path.join(stageWeb, 'index.html'));
stagedIndex.text = replaceOne(stagedIndex.text,
    /window\.RP_LOCAL_VERSION\s*=\s*'[^']+'\s*;\s*window\.RP_LOCAL_RELEASE\s*=\s*\d+\s*;/g,
    sVersionMarker[0], 'S edition version marker');
writeText(stagedIndex);

const reviewState = readText(path.join(sourceRoot, 'scripts/s-edition/review-app-state.js')).text.trimEnd();
const app = readText(path.join(stageWeb, 'assets/js/app.js'));
const novelStateMarker = '        // Novel State';
if (app.text.split(novelStateMarker).length !== 2) throw new Error('S review app state insertion: expected one Novel State marker');
app.text = app.text.replace(novelStateMarker, reviewState + '\n\n' + novelStateMarker);
const exposed = '            showCharacterExportModal, openCharacterExportModal, confirmCharacterExport, // Character Export Modal';
app.text = replaceOne(app.text, new RegExp('showCharacterExportModal, openCharacterExportModal, confirmCharacterExport, // Character Export Modal', 'g'),
    '            isReviewLoading, reviewUrl, onReviewLoad, reviewCapture, reviewCards, toggleReviewCapture, openReviewDesk,\n' + exposed,
    'S review app exposure');
writeText(app);

for (const relative of ['index.html', 'assets/themes/classic/layout.html']) {
    const page = readText(path.join(stageWeb, relative));
    const label = relative === 'index.html' ? 'S main layout' : 'S classic layout';
    const reviewView = [
        '            <!-- Review Desk View -->',
        '            <div v-if="currentView === \'review\'" class="h-full overflow-hidden flex flex-col bg-gray-50 relative">',
        '                <embedded-view-content title="审卡台" :src="reviewUrl" :loading="isReviewLoading"',
        '                    loading-text="加载审卡台中..." @back="shellGoBack" @load="onReviewLoad">',
        '                </embedded-view-content>',
        '            </div>',
        ''
    ].join('\n');
    page.text = replaceOne(page.text, /            <!-- Novel View -->/g, reviewView + '            <!-- Novel View -->', label + ' review view');

    const panels = page.text.match(/<stream-import-panel\b[\s\S]*?<\/stream-import-panel>/g) || [];
    if (panels.length !== 1) throw new Error(label + ': expected one stream import panel, found ' + panels.length);
    const launcher = '<review-desk-floating-ball v-if="currentView !== \'chat\'" :clock-side="settings.chatBallSide" :clock-visible="settings.chatBallEnabled && chatBall.clockShape" :disabled="isNavigationOpen || onlineOpen" :open="openReviewDesk"></review-desk-floating-ball>';
    page.text = page.text.replace(panels[0], panels[0] + '\n        ' + launcher);

    const modalTag = /<character-export-modal\b[^>]*:show="showCharacterExportModal"[^>]*>/g;
    page.text = replaceOne(page.text, modalTag,
        tag => tag.includes(':review-available=') ? tag : tag.replace('>', ' :review-available="true">'),
        label + ' review export option');
    if (/title="打开本地审卡台"/.test(page.text)) throw new Error(label + ': plaza toolbar review button remains');
    writeText(page);
}

const compile = spawnSync(process.execPath, [path.join(sourceRoot, 'scripts/compile-ui.cjs')], {
    cwd: sourceRoot,
    env: { ...process.env, RPHUB_UI_ROOT: stageRoot },
    encoding: 'utf8',
    windowsHide: true
});
if (compile.status !== 0) {
    throw new Error('S UI compilation failed.\n' + (compile.stdout || '') + '\n' + (compile.stderr || ''));
}
const output = compile.stdout.trim();
if (output) process.stdout.write(output + '\n');
console.log('Applied the S review launcher and export route to ' + stageWeb);
