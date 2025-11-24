// API 基础 URL
const API_BASE = '';

// DOM 元素
const startIndexBtn = document.getElementById('startIndexBtn');
const indexStatus = document.getElementById('indexStatus');
const statusText = document.getElementById('statusText');
const progressText = document.getElementById('progressText');
const progressBar = document.getElementById('progressBar');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const topKSelect = document.getElementById('topKSelect');
const searchInfo = document.getElementById('searchInfo');
const resultsContainer = document.getElementById('resultsContainer');

// 状态
let isIndexing = false;
let pollInterval = null;

/**
 * 开始索引
 */
async function startIndexing() {
    try {
        startIndexBtn.disabled = true;
        startIndexBtn.querySelector('.btn-text').textContent = '索引中...';
        
        const response = await fetch(`${API_BASE}/api/index`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
        });

        const result = await response.json();

        if (result.success) {
            isIndexing = true;
            indexStatus.style.display = 'block';
            // 开始轮询状态
            startPolling();
        } else {
            alert(`索引失败: ${result.error}`);
            startIndexBtn.disabled = false;
            startIndexBtn.querySelector('.btn-text').textContent = '开始索引';
        }
    } catch (error) {
        console.error('启动索引失败:', error);
        alert(`启动索引失败: ${error.message}`);
        startIndexBtn.disabled = false;
        startIndexBtn.querySelector('.btn-text').textContent = '开始索引';
    }
}

/**
 * 开始轮询索引状态
 */
function startPolling() {
    if (pollInterval) {
        clearInterval(pollInterval);
    }

    // 立即获取一次状态
    checkIndexStatus();

    // 每秒轮询一次
    pollInterval = setInterval(checkIndexStatus, 1000);
}

/**
 * 停止轮询
 */
function stopPolling() {
    if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
    }
}

/**
 * 检查索引状态
 */
async function checkIndexStatus() {
    try {
        const response = await fetch(`${API_BASE}/api/index/status`);
        const result = await response.json();

        if (result.success && result.data) {
            updateIndexStatus(result.data);
        }
    } catch (error) {
        console.error('获取索引状态失败:', error);
    }
}

/**
 * 更新索引状态显示
 */
function updateIndexStatus(status) {
    if (status.error) {
        statusText.textContent = `错误: ${status.error}`;
        statusText.style.color = 'var(--danger-color)';
        stopPolling();
        startIndexBtn.disabled = false;
        startIndexBtn.querySelector('.btn-text').textContent = '重新索引';
        return;
    }

    if (status.isIndexing) {
        statusText.textContent = '正在索引...';
        statusText.style.color = 'var(--primary-color)';
        progressText.textContent = `${status.processedFiles}/${status.totalFiles} 个文件 (${status.progress}%)`;
        progressBar.style.width = `${status.progress}%`;
    } else if (status.isCompleted) {
        statusText.textContent = '索引完成';
        statusText.style.color = 'var(--secondary-color)';
        progressText.textContent = `共处理 ${status.totalChunks} 个代码块`;
        progressBar.style.width = '100%';
        stopPolling();
        startIndexBtn.disabled = false;
        startIndexBtn.querySelector('.btn-text').textContent = '重新索引';
    }
}

/**
 * 搜索代码
 */
async function searchCode() {
    const query = searchInput.value.trim();
    const topK = parseInt(topKSelect.value);

    if (!query) {
        showSearchInfo('请输入搜索内容', 'error');
        return;
    }

    try {
        searchBtn.disabled = true;
        searchBtn.textContent = '搜索中...';
        showSearchInfo('正在搜索...', 'success');

        // 显示加载状态
        resultsContainer.innerHTML = '<div class="loading">正在搜索</div>';

        const response = await fetch(`${API_BASE}/api/search`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ query, topK }),
        });

        const result = await response.json();

        if (result.success && result.data) {
            displayResults(result.data);
            showSearchInfo(`找到 ${result.data.length} 个相关代码片段`, 'success');
        } else {
            showSearchInfo(result.error || '搜索失败', 'error');
            resultsContainer.innerHTML = `
                <div class="empty-state">
                    <p>❌ ${result.error || '搜索失败'}</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('搜索失败:', error);
        showSearchInfo(`搜索失败: ${error.message}`, 'error');
        resultsContainer.innerHTML = `
            <div class="empty-state">
                <p>❌ 搜索失败</p>
                <p class="hint">${error.message}</p>
            </div>
        `;
    } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = '搜索';
    }
}

/**
 * 显示搜索信息
 */
function showSearchInfo(message, type = 'success') {
    searchInfo.textContent = message;
    searchInfo.className = `search-info ${type}`;
    searchInfo.style.display = 'block';

    // 3秒后自动隐藏成功消息
    if (type === 'success') {
        setTimeout(() => {
            searchInfo.style.display = 'none';
        }, 3000);
    }
}

/**
 * 显示搜索结果
 */
function displayResults(results) {
    if (!results || results.length === 0) {
        resultsContainer.innerHTML = `
            <div class="empty-state">
                <p>😕 未找到相关代码片段</p>
                <p class="hint">试试其他搜索词</p>
            </div>
        `;
        return;
    }

    const html = results.map((result, index) => `
        <div class="result-item">
            <div class="result-header">
                <div class="result-file" title="${escapeHtml(result.filePath)}">
                    📄 ${escapeHtml(result.fileName)}
                </div>
                <div class="result-meta">
                    <span>行 ${result.startLine}-${result.endLine}</span>
                    ${result.score !== undefined ? 
                        `<span class="result-score">相似度: ${(result.score * 100).toFixed(1)}%</span>` 
                        : ''}
                </div>
            </div>
            <div class="result-code">
                <pre><code>${escapeHtml(result.content)}</code></pre>
            </div>
        </div>
    `).join('');

    resultsContainer.innerHTML = html;
}

/**
 * HTML 转义
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * 初始化
 */
function init() {
    // 绑定事件
    startIndexBtn.addEventListener('click', startIndexing);
    searchBtn.addEventListener('click', searchCode);
    
    // 搜索框回车事件
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            searchCode();
        }
    });

    // 页面加载时检查索引状态
    checkIndexStatus();

    console.log('代码向量搜索系统已初始化');
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

