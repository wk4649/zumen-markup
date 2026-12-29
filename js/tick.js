let h = 0; onmessage = (e) => { clearTimeout(h); if (e.data != null) h = setTimeout(() => postMessage(1), Math.min(e.data, 2e9)); }; // 画面が隠れていても遅れにくいタイマー
