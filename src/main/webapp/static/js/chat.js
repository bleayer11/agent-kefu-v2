/* ============================================================
   聊天页交互 v2
   - 发消息 → 落库拿 messageId → SSE 流式接字（打字机效果）
   - 新增：头像气泡、时间戳、快捷提问、表情、点赞点踩、提示音、历史会话栏
   ============================================================ */
(function () {
    var CTX = window.CTX || '';
    var sessionId = window.SESSION_ID || 0;
    var msgList = document.getElementById('msgList');
    var input = document.getElementById('input');
    var sendBtn = document.getElementById('sendBtn');
    var handoffBtn = document.getElementById('handoffBtn');
    var newBtn = document.getElementById('newBtn');
    var soundBtn = document.getElementById('soundBtn');
    var emojiBtn = document.getElementById('emojiBtn');
    var emojiPop = document.getElementById('emojiPop');
    var historyList = document.getElementById('historyList');
    var railCount = document.getElementById('railCount');

    var streaming = false;
    var handoffDone = false;

    /* ---------- 提示音（Web Audio 合成，不需要音频文件） ---------- */
    var soundOn = localStorage.getItem('chatSound') !== 'off';
    function renderSoundBtn() {
        soundBtn.textContent = soundOn ? '🔔' : '🔕';
        soundBtn.title = soundOn ? '提示音已开，点击关闭' : '提示音已关，点击开启';
    }
    renderSoundBtn();

    soundBtn.addEventListener('click', function () {
        soundOn = !soundOn;
        localStorage.setItem('chatSound', soundOn ? 'on' : 'off');
        renderSoundBtn();
        if (soundOn) beep();
    });

    function beep() {
        if (!soundOn) return;
        try {
            var Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            var ctx = beep.ctx || (beep.ctx = new Ctx());
            if (ctx.state === 'suspended') ctx.resume();
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
            osc.start();
            osc.stop(ctx.currentTime + 0.26);
        } catch (ignore) {
        }
    }

    /* ---------- 基础工具 ---------- */
    function post(url, body) {
        return fetch(CTX + url, {
            method: 'POST',
            headers: {'Content-Type': 'application/json;charset=UTF-8'},
            body: JSON.stringify(body || {})
        }).then(function (r) {
            return r.json();
        });
    }

    function scrollBottom() {
        msgList.scrollTop = msgList.scrollHeight;
    }

    /* SSE 里换行被转义成了字面量 \n，这里还原 */
    function unescape(text) {
        return String(text).replace(/\\n/g, '\n');
    }

    /* "2026-12-23 19:07:40.0" → "12-23 19:07" */
    function shortTime(t) {
        if (!t) return '';
        var s = String(t);
        return s.length >= 16 ? s.substring(5, 16) : s;
    }

    var AVATARS = {assistant: '🤖', agent: '🧑‍💼'};
    var META_NAMES = {assistant: '智能客服', agent: '人工客服'};

    /* role: user / assistant / agent */
    function addMessage(role, content, meta, createTime) {
        var wrap = document.createElement('div');
        wrap.className = 'msg ' + (role === 'user' ? 'user' : role);

        var avatar = document.createElement('div');
        avatar.className = 'm-avatar';
        if (role === 'user') {
            avatar.textContent = '我';
        } else {
            avatar.textContent = AVATARS[role] || '🤖';
        }
        wrap.appendChild(avatar);

        var body = document.createElement('div');
        body.className = 'body';

        if (role !== 'user') {
            var m = document.createElement('div');
            m.className = 'meta';
            var name = meta || META_NAMES[role] || '智能客服';
            m.textContent = createTime ? name + ' · ' + shortTime(createTime) : name;
            body.appendChild(m);
        }
        var bubble = document.createElement('div');
        bubble.className = 'bubble';
        bubble.textContent = content;
        body.appendChild(bubble);
        wrap.appendChild(body);
        msgList.appendChild(wrap);
        scrollBottom();
        return {body: body, bubble: bubble};
    }

    /* ---------- 点赞 / 点踩 ---------- */
    function addFeedbackTools(body, messageId, savedRating) {
        if (!messageId) return;
        var tools = document.createElement('div');
        tools.className = 'msg-tools';

        var up = document.createElement('button');
        up.className = 'fb-btn';
        up.type = 'button';
        up.dataset.rating = 'up';
        up.title = '有帮助';
        up.textContent = '👍';

        var down = document.createElement('button');
        down.className = 'fb-btn';
        down.type = 'button';
        down.dataset.rating = 'down';
        down.title = '没帮助';
        down.textContent = '👎';

        var tip = document.createElement('span');
        tip.className = 'fb-tip';

        function paint(rating) {
            up.classList.toggle('on', rating === 'up');
            down.classList.toggle('on', rating === 'down');
            tip.textContent = rating === 'up' ? '感谢反馈！' : (rating === 'down' ? '已记录，我们会改进' : '');
        }

        function send(rating) {
            post('/api/chat/feedback', {messageId: messageId, rating: rating}).then(function (res) {
                if (res.code === 0) {
                    paint(rating);
                }
            });
        }

        up.addEventListener('click', function () {
            send('up');
        });
        down.addEventListener('click', function () {
            send('down');
        });

        tools.appendChild(up);
        tools.appendChild(down);
        tools.appendChild(tip);
        if (savedRating) {
            paint(savedRating);
        }
        body.appendChild(tools);
    }

    /* ---------- 历史消息 ---------- */
    function loadHistory() {
        fetch(CTX + '/api/chat/history?sessionId=' + sessionId)
            .then(function (r) {
                return r.json();
            })
            .then(function (res) {
                if (res.code !== 0) {
                    return;
                }
                var list = res.data.messages || [];
                if (!list.length) {
                    addMessage('assistant',
                        '你好，我是智选商城的智能客服 🤖\n退换货、物流、积分、发票都可以问我；\n如果解决不了，点右上角「转人工」我帮你叫人工客服。');
                    return;
                }
                list.forEach(function (m) {
                    if (m.role === 'user') {
                        addMessage('user', m.content, null, m.createTime);
                    } else if (m.role === 'agent') {
                        addMessage('agent', m.content, '人工客服', m.createTime);
                        beep();
                    } else {
                        var h = addMessage('assistant', m.content, null, m.createTime);
                        addFeedbackTools(h.body, m.id, m.rating);
                    }
                });
            });
    }

    /* ---------- 左侧历史会话栏 ---------- */
    var STATUS_TEXT = {AI: 'AI 中', WAIT_HUMAN: '等待客服', HUMAN: '人工中', CLOSED: '已结束'};
    var STATUS_CLS = {AI: 'badge ai', WAIT_HUMAN: 'badge wait', HUMAN: 'badge human', CLOSED: 'badge closed'};

    function loadRail() {
        fetch(CTX + '/api/chat/sessions')
            .then(function (r) {
                return r.json();
            })
            .then(function (res) {
                if (res.code !== 0 || !historyList) return;
                var list = res.data.sessions || [];
                railCount.textContent = list.length ? list.length + ' 条' : '';
                historyList.innerHTML = '';
                if (!list.length) {
                    historyList.innerHTML = '<div class="muted" style="padding: 10px;">还没有历史会话</div>';
                    return;
                }
                list.forEach(function (s) {
                    var a = document.createElement('a');
                    a.className = 'history-item' + (s.id === sessionId ? ' current' : '');
                    a.href = CTX + '/chat?sessionId=' + s.id;

                    var top = document.createElement('div');
                    top.className = 'hi-top';
                    var title = document.createElement('span');
                    title.textContent = (s.title && s.title !== 'null') ? s.title : ('会话 #' + s.id);
                    var badge = document.createElement('span');
                    badge.className = 'hi-status ' + (STATUS_CLS[s.status] || 'badge');
                    badge.textContent = STATUS_TEXT[s.status] || s.status;
                    top.appendChild(title);
                    top.appendChild(badge);

                    var sub = document.createElement('div');
                    sub.className = 'hi-sub';
                    sub.textContent = shortTime(s.updateTime);

                    a.appendChild(top);
                    a.appendChild(sub);
                    historyList.appendChild(a);
                });
            });
    }

    /* ---------- SSE 流式 ---------- */
    function stream(messageId) {
        var h = addMessage('assistant', '');
        var bubble = h.bubble;

        /* 先摆三个跳动的小点，字来了再替换成内容 */
        bubble.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';

        var got = false;
        var es = new EventSource(CTX + '/api/stream?messageId=' + messageId);

        es.onmessage = function (e) {
            if (!got) {
                got = true;
                bubble.textContent = '';
            }
            bubble.textContent += unescape(e.data);
            scrollBottom();
        };

        es.addEventListener('handoff', function (e) {
            addMessage('assistant', '（已为你转接人工客服：' + unescape(e.data) + '）');
        });

        es.addEventListener('done', function (e) {
            es.close();
            streaming = false;
            sendBtn.disabled = false;
            if (!got) {
                bubble.innerHTML = '';
                bubble.textContent = '抱歉，刚才没生成出来，请重试一次。';
            }
            /* done 的 data 是 AI 回复落库后的消息 id，拿来做点赞点踩 */
            var replyId = parseInt(e.data, 10);
            if (!isNaN(replyId) && replyId > 0) {
                addFeedbackTools(h.body, replyId, null);
            }
            beep();
            scrollBottom();
            loadRail();
        });

        es.onerror = function () {
            /* 连接断了（比如服务重启）：补一句话，别让气泡一直闪 */
            es.close();
            streaming = false;
            sendBtn.disabled = false;
            if (!got) {
                bubble.innerHTML = '';
                bubble.textContent = '网络好像断了，请重试。';
            }
        };
    }

    /* ---------- 发送 ---------- */
    function send() {
        var text = input.value.trim();
        if (!text || streaming) {
            return;
        }
        if (handoffDone) {
            addMessage('assistant', '当前会话已转人工，AI 不再回答；你发送的消息人工客服可以看到。');
            return;
        }
        input.value = '';
        addMessage('user', text);
        streaming = true;
        sendBtn.disabled = true;

        post('/api/chat/send', {message: text, sessionId: sessionId}).then(function (res) {
            if (res.code !== 0) {
                addMessage('assistant', res.msg || '发送失败');
                streaming = false;
                sendBtn.disabled = false;
                return;
            }
            sessionId = res.data.sessionId;
            if (res.data.handoff) {
                streaming = false;
                sendBtn.disabled = false;
                handoffDone = true;
                addMessage('assistant', res.data.tip || '已转接人工客服');
                return;
            }
            stream(res.data.messageId);
        }).catch(function () {
            addMessage('assistant', '请求失败，检查一下服务是否还活着。');
            streaming = false;
            sendBtn.disabled = false;
        });
    }

    sendBtn.addEventListener('click', send);

    input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
        }
    });

    /* ---------- 快捷提问 ---------- */
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (chip) {
        chip.addEventListener('click', function () {
            if (streaming) return;
            input.value = chip.textContent;
            send();
        });
    });

    /* ---------- 表情 ---------- */
    emojiBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        emojiPop.hidden = !emojiPop.hidden;
    });

    Array.prototype.forEach.call(emojiPop.querySelectorAll('button'), function (b) {
        b.addEventListener('click', function () {
            var s = input.selectionStart || input.value.length;
            var e = input.selectionEnd || input.value.length;
            input.value = input.value.substring(0, s) + b.textContent + input.value.substring(e);
            input.focus();
            var pos = s + b.textContent.length;
            input.setSelectionRange(pos, pos);
            emojiPop.hidden = true;
        });
    });

    document.addEventListener('click', function (e) {
        if (!emojiPop.hidden && !emojiPop.contains(e.target) && e.target !== emojiBtn) {
            emojiPop.hidden = true;
        }
    });

    /* ---------- 转人工 / 新会话 ---------- */
    handoffBtn.addEventListener('click', function () {
        if (!confirm('转人工后由人工客服接手，AI 会暂停回答，确定吗？')) {
            return;
        }
        post('/api/handoff/request', {sessionId: sessionId, reason: '用户点击转人工，AI 未能解决'})
            .then(function (res) {
                if (res.code !== 0) {
                    alert(res.msg || '转人工失败');
                    return;
                }
                handoffDone = true;
                addMessage('assistant', '已为你转接人工客服（工单号 ' + res.data.ticketId +
                    '），人工客服正在接入，你的消息她都能看到。');
                loadRail();
            });
    });

    newBtn.addEventListener('click', function () {
        if (!confirm('当前会话会被结束并新建一条，历史记录里仍可查看，确定吗？')) {
            return;
        }
        post('/api/chat/reset', {}).then(function () {
            location.href = CTX + '/chat';
        });
    });

    loadHistory();
    loadRail();
})();
