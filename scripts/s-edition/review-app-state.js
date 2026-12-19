        // S 版审卡台状态：广场下载保留送审，其他页面不拦截普通 PNG。
        const isReviewLoading = ref(true);
        const reviewUrl = ref('./review.html?t=' + Date.now());
        const reviewCapture = ref(true);
        let reviewFrameReady = false;
        const reviewCards = [];
        const getReviewFrame = () => document.querySelector('iframe[src*="review.html"]');
        const flushReviewCards = () => {
            if (!reviewFrameReady) return;
            const target = getReviewFrame()?.contentWindow;
            if (!target) return;
            while (reviewCards.length) {
                target.postMessage({ type: 'RPHUB_REVIEW_CARD', ...reviewCards.shift() }, '*');
            }
        };
        const onReviewLoad = () => {
            isReviewLoading.value = false;
            try {
                const doc = getReviewFrame()?.contentDocument;
                if (!doc || !doc.querySelector('#app')) {
                    showToast('审卡台页面未加载：' + (doc?.title || '空白页面'), 'error');
                    return;
                }
            } catch (error) {
                showToast('审卡台页面无法读取：' + (error.message || error), 'error');
                return;
            }
            reviewFrameReady = true;
            flushReviewCards();
        };
        const syncReviewCaptureToNative = (value, oneShot = false) => {
            const enabled = !!value && (oneShot || currentView.value === 'square');
            try { window.AndroidBridge?.setReviewCapture?.(enabled); } catch (_) {}
        };
        nextTick(() => syncReviewCaptureToNative(reviewCapture.value));
        window.rphubReceiveReviewDownload = async (relative, name) => {
            try {
                const raw = window.RPLocalFiles?.readReviewImage?.(relative)
                    || window.RPLocalFiles?.readImage?.(relative);
                if (!raw) throw new Error('本地审卡缓存不可读');
                const result = JSON.parse(raw);
                const encoded = result?.value?.base64;
                if (!result?.ok || !encoded) throw new Error(result?.error || '本地审卡缓存为空');
                const binary = atob(encoded);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
                reviewCards.push({ buffer: bytes.buffer, name: name || '审核卡.png' });
                if (reviewCards.length > 8) reviewCards.splice(0, reviewCards.length - 8);
                try { window.RPLocalFiles?.remove?.(relative); } catch (_) {}
                reviewCapture.value = true;
                syncReviewCaptureToNative(true);
                openReviewDesk();
            } catch (error) {
                showToast('审卡台读取下载失败：' + (error.message || error), 'error');
            }
        };
        window.rphubReviewDownloadError = message => showToast(message || '下载角色卡失败', 'error');
        window.rphubExportCharacterToReview = async index => {
            const keepPlazaCapture = currentView.value === 'square' && reviewCapture.value;
            await exportCharacterPng(index, { restoreCapture: keepPlazaCapture });
        };
        const openReviewDesk = () => {
            syncReviewCaptureToNative(reviewCapture.value);
            try {
                if (window.AndroidBridge?.openReview) {
                    window.AndroidBridge.openReview();
                    return;
                }
            } catch (error) {
                console.warn('Open native review window failed:', error);
            }
            if (currentView.value !== 'review') {
                isReviewLoading.value = true;
                navigateWorkspace('review');
            }
            setTimeout(() => {
                if (currentView.value === 'review' && isReviewLoading.value) {
                    showToast('审卡台加载超时，请返回后重试', 'error');
                }
            }, 10000);
            nextTick(flushReviewCards);
        };
        const toggleReviewCapture = () => {
            reviewCapture.value = !reviewCapture.value;
            syncReviewCaptureToNative(reviewCapture.value);
            if (!reviewCapture.value) reviewCards.length = 0;
            showToast(reviewCapture.value
                ? '审核模式已开启：广场下载的卡会送进审卡台'
                : '审核模式已关闭：广场下载恢复导入角色库',
                reviewCapture.value ? 'success' : 'info');
        };
        watch(currentView, view => {
            if (view !== 'review') reviewFrameReady = false;
            syncReviewCaptureToNative(reviewCapture.value);
        });
