/* ===== 仿真做题界面：卷面 + 答题卡 + 逐题计时 ===== */
(function(){
  var $ = function(s){ return document.querySelector(s); };
  var esc = function(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };

  var qs = new URLSearchParams(location.search);
  var paperId = qs.get('id') || '';
  var PAPERS = window.TIKU_PAPERS || (window.TIKU_PAPER ? [window.TIKU_PAPER] : []);
  var paper = null;
  for(var i=0;i<PAPERS.length;i++){ if(PAPERS[i].paper_id===paperId||PAPERS[i].id===paperId){ paper=PAPERS[i]; break; } }
  if(!paper){
    document.body.innerHTML = '<div style="max-width:600px;margin:80px auto;text-align:center;font-family:sans-serif">'
      + '<h2 style="color:#332e26">未找到这套试卷</h2><p style="color:#8a7f6d">请从<a href="tiku.html" style="color:#d8703c">题库页</a>选择试卷进入。</p></div>';
    return;
  }

  var M = paper.meta || {};
  var DURATION = (M.duration_min || paper.duration || 150) * 60;
  var STORE_KEY = 'hm_exam_' + paperId;

  /* ---------- 展开题目 ---------- */
  var Q = [];  // {key,qid,sec,secName,type,stem,options,score,optional,subIdx}
  (paper.sections||[]).forEach(function(s){
    (s.groups||[]).forEach(function(g){
      (g.questions||[]).forEach(function(q){
        if(q.sub_questions && q.sub_questions.length){
          q.sub_questions.forEach(function(sq, si){
            Q.push({key:q.qid+'-'+si, qid:q.qid, subIdx:si, sec:s.section_id, secName:s.section_name,
                    type:'subjective', stem:sq.stem||'', options:null, score:sq.score||q.score,
                    optional:q.optional, ref:(sq.answer_items||[]).join('；')||(sq.answer||''), analysis:sq.analysis||'', rubric:q.rubric||null});
          });
        } else {
          Q.push({key:String(q.qid), qid:q.qid, subIdx:-1, sec:s.section_id, secName:s.section_name,
                  type:q.options?'choice':'subjective', stem:q.stem||'', options:q.options||null,
                  score:q.score||0, optional:q.optional, ref:q.answer||'', analysis:q.analysis||'', rubric:q.rubric||null});
        }
      });
    });
  });

  /* ---------- 状态 ---------- */
  var state = { ans:{}, times:{}, selfGrade:{}, remain:DURATION, submitted:false, started:false };
  var restored = false;
  try{
    var saved = JSON.parse(localStorage.getItem(STORE_KEY)||'null');
    if(saved){
      state.ans = saved.ans||{}; state.times = saved.times||{}; state.selfGrade = saved.selfGrade||{};
      state.remain = (typeof saved.remain==='number') ? saved.remain : DURATION;
      if(saved.submitted){ state.submitted = true; window.__showReport = true; }
      if(saved.started){ state.started = true; }
      else restored = Object.keys(state.ans).length>0 || Object.keys(state.times).length>0;
    }
  }catch(e){}

  var activeKey = Q.length ? Q[0].key : null;
  function fmt(sec){ sec=Math.max(0,Math.round(sec)); var m=Math.floor(sec/60), s=sec%60; return m+':'+(s<10?'0':'')+s; }

  function persist(){
    try{ localStorage.setItem(STORE_KEY, JSON.stringify({
      ans:state.ans, times:state.times, selfGrade:state.selfGrade, remain:state.remain, submitted:state.submitted, started:state.started, savedAt:Date.now()
    })); }catch(e){}
  }


  /* 材料逐行渲染：⟪⟫→下划线；材料N标签加粗；出处行居右；注释/诗词特殊排版 */
  var U1 = '\u27EA', U2 = '\u27EB';
  function escLine(line, isPoem){
    var s = esc(line)
      .replace(new RegExp(U1+'w','g'), '<u class="wavy">')
      .replace(new RegExp(U1,'g'), '<u>')
      .replace(new RegExp(U2,'g'), '</u>');
    if(/^\s*[（(](摘编自|选自|节选自|摘自|根据|原载|来源|编自|取材于)/.test(line)) return '<span class="pmat-src">'+s+'</span>';
    if(/^\s*(\[注\]|【注】|注[：:]|注\s)/.test(line)) return '<span class="pmat-note">'+s+'</span>';
    if(/^\s*材料[一二三四五][：:]/.test(line)){
      return '<span class="pmat-label">'+s.replace(/^\s*(材料[一二三四五][：:])/,'<b>$1</b>')+'</span>';
    }
    if(isPoem){
      if(/^\s*[〔\[]?[^，。；：]{1,12}\s*$/.test(line)) return '<span class="pmat-ptitle">'+s+'</span>';
      return '<span class="pmat-poem">'+s+'</span>';
    }
    return '<span class="pmat-line">'+s+'</span>';
  }
  function renderMatLines(text, isPoem, label){
    var lines = String(text==null?'':text).split('\n');
    var inner = lines.map(function(l){ return escLine(l, isPoem); }).join('<br>');
    return '<div class="pmaterial'+(isPoem?' pmat-ispoem':'')+'">'+(label?'<span class="mlabel">'+esc(label)+'</span>':'')+inner+'</div>';
  }


  /* 题干表格渲染：三线表 + 斜线格 */
  function renderStemTable(tb){
    if(!tb) return '';
    var h = '<table class="stem-table">';
    if(tb.caption){
      var span = (tb.head ? tb.head.length : (tb.rows[0]||[]).length) || 1;
      h += '<caption class="st-cap" colspan="0">'+esc(tb.caption)+'</caption>';
    }
    if(tb.head){
      h += '<thead><tr>';
      tb.head.forEach(function(c){
        h += c === '__SLASH__' ? '<th class="st-slash"></th>' : '<th>'+esc(c)+'</th>';
      });
      h += '</tr></thead>';
    }
    if(tb.rows){
      h += '<tbody>';
      tb.rows.forEach(function(r){
        h += '<tr>';
        r.forEach(function(c){
          h += c === '__SLASH__' ? '<td class="st-slash"></td>' : '<td>'+esc(c)+'</td>';
        });
        h += '</tr>';
      });
      h += '</tbody>';
    }
    h += '</table>';
    return h;
  }

  /* ---------- 渲染左：卷面 ---------- */
  var h = '<div class="paper-head"><h1>'+esc(paper.title)+'</h1>'
    + '<div class="ph-sub">'+esc(M.full_name || paper.full_name || paper.title)+'　·　满分 '
    + (paper.meta && paper.meta.total_score || 150)+' 分　·　考试时间 '
    + (paper.meta && paper.meta.duration_min || 150)+' 分钟</div></div>'
    + '<div class="paper-note">注意事项：① 答卷前，考生务必将自己的姓名、准考证号填写在答题卡上。② 回答选择题时，选出每小题答案后用鼠标点击答题卡上对应题号的填涂框。③ 回答非选择题时，将答案写在答题卡上各题号对应的答题区域内，写在试卷、草稿纸和答题卡非答题区域均无效。</div>';
  (paper.sections||[]).forEach(function(s){
    h += '<div class="psec"><div class="psec-head">'+esc(s.section_name)+'</div>';
    (s.groups||[]).forEach(function(g){
      if(g.lead) h += '<div class="pgroup-lead">'+esc(g.lead)+'</div>';
      if(g.material_title) h += '<div class="pmat-title">'+esc(g.material_title)+'</div>';
      if(g.material_author) h += '<div class="pmat-author">'+esc(g.material_author)+'</div>';
      var isPoem = /诗|词/.test(g.genre||'');
      (g.materials||[]).forEach(function(m){
        h += renderMatLines(m.text, isPoem, m.label);
      });
      (g.questions||[]).forEach(function(q){
        h += '<div class="pq" id="pq-'+esc(String(q.qid))+'" data-qid="'+esc(String(q.qid))+'">';
        if(q.sub_questions && q.sub_questions.length){
          q.sub_questions.forEach(function(sq, si){
            h += '<div class="pq-stem"><b>'+esc(q.qid)+'.('+ (si+1) +')</b>　'+esc(sq.stem||'')+'</div>' + (si===0?renderStemTable(q.table):'');
          });
        } else {
          h += '<div class="pq-stem"><b>'+esc(q.qid)+'.</b>'+esc(q.stem||'')
            + (q.optional ? '<span class="pq-tag">选做</span>' : '') + '</div>' + renderStemTable(q.table);
          if(q.options){
            Object.keys(q.options).forEach(function(k){
              h += '<span class="pq-opt opt-row">'+esc(k)+'. '+esc(q.options[k])+'</span>';
            });
          }
        }
        h += '</div>';
      });
    });
    h += '</div>';
  });
  $('#paperSheet').innerHTML = h;
  $('#etTitle').textContent = M.full_name || paper.full_name || paper.title;
  $('#etSub').textContent = '共 ' + Q.length + ' 个作答点 · 交卷后生成时长与采分点报告';

  /* ---------- 渲染右：答题卡 ---------- */
  var sh = '';
  var lastSec = null;
  Q.forEach(function(q){
    if(q.sec !== lastSec){
      sh += '<div class="sheet-sec">'+esc(q.secName)+'</div>';
      lastSec = q.sec;
    }
    if(q.type==='choice'){
      sh += '<div class="bubble-grid" id="bg-'+esc(q.key)+'">'
        + '<span class="bubble-q"><span class="bnum">'+esc(q.qid)+'</span></span>';
      Object.keys(q.options).forEach(function(k){
        sh += '<button type="button" class="bubble" data-key="'+esc(q.key)+'" data-opt="'+esc(k)+'" title="第'+esc(q.qid)+'题 选 '+esc(k)+'">'+esc(k)+'</button>';
      });
      sh += '</div>';
    } else {
      var big = q.score >= 40 ? ' zuowen' : '';
      var isEssay = q.score >= 40;
      var cap = isEssay ? (q.score >= 55 ? 1000 : (q.score >= 45 ? 900 : 800)) : Math.max(60, (q.score||4) * 45);
      var zuowenTip = isEssay ? '<div class="zw-tip">作文（' + esc(q.score) + ' 分）建议手写后拍照上传以获取机考初评，可一键申请狐门主免费讲评机会</div>' : '';  // 作文字格按分值适配：60分1000格/50分900格/40-45分800格；简答约45字/分
      sh += '<div class="ans-box'+big+'" data-key="'+esc(q.key)+'" data-capacity="'+cap+'">'
        + zuowenTip
        + '<div class="ab-label"><span>第 '+esc(q.qid)+(q.subIdx>=0?' 题（'+(q.subIdx+1)+'）':' 题')+'</span>'
        + '<span class="ab-score">'+esc(q.score)+' 分</span>'
        + '<span class="ab-cap" data-cap="'+esc(q.key)+'">容量约 '+cap+' 字</span>'
        + '<span class="ab-time" data-time="'+esc(q.key)+'">0:00</span></div>'
        + '<textarea placeholder="在此区域作答…" data-key="'+esc(q.key)+'" maxlength="'+cap+'"></textarea>'
        + '<div class="ab-tools">'
        + '<label class="file-btn">📷 拍照上传手写答案<input type="file" accept="image/*" data-hw="'+esc(q.key)+'"></label>'
        + '<span class="hw-note">AI 识别即将上线，上传仅作留存</span>'
        + '<span class="ab-count" data-count="'+esc(q.key)+'">0 字</span>'
        + '</div>'
        + '<div class="hw-thumb" id="hw-'+esc(q.key)+'"><img alt=""><span>已上传手写照片</span></div>'
        + '</div>';
    }
  });
  $('#sheetBody').innerHTML = sh;

  /* ---------- 交互 ---------- */
  // 选择题填涂
  document.querySelectorAll('.bubble').forEach(function(b){
    b.addEventListener('click', function(){
      var key = b.dataset.key, opt = b.dataset.opt;
      var cur = state.ans[key];
      state.ans[key] = (cur===opt) ? '' : opt;
      document.querySelectorAll('.bubble[data-key="'+key+'"]').forEach(function(x){
        x.classList.toggle('on', x.dataset.opt===state.ans[key]);
      });
      activeKey = key; persist();
    });
  });
  // 主观题输入 & 计时激活
  document.querySelectorAll('.ans-box').forEach(function(box){
    var key = box.dataset.key;
    var ta = box.querySelector('textarea');
    ta.value = state.ans[key] || '';
    updateCount(key);
    // 按容量等比给空间：每行约 (宽度/15) 字，行高 28px
    (function sizeBox(){
      var cap = capOf(key);
      var cpl = Math.max(10, Math.floor((ta.clientWidth || 360) / 15));
      var lines = Math.min(34, Math.max(3, Math.ceil(cap / cpl)));
      ta.style.height = (lines * 28 + 20) + 'px';
      ta.style.resize = 'none';
    })();
    ta.addEventListener('input', function(){
      state.ans[key] = ta.value; updateCount(key); persist();
    });
    box.addEventListener('focusin', function(){ setActive(key); });
    box.addEventListener('click',  function(){ setActive(key); });
  });
  function capOf(key){
    var box = document.querySelector('.ans-box[data-key="'+key+'"]');
    return box ? +box.dataset.capacity || 0 : 0;
  }
  function updateCount(key){
    var c = document.querySelector('[data-count="'+key+'"]');
    if(!c) return;
    var n = (state.ans[key]||'').replace(/\s/g,'').length;
    var cap = capOf(key);
    c.textContent = cap ? (n+' / '+cap+' 字') : (n+' 字');
    var over = cap ? n - cap : 0;
    c.classList.toggle('warn', over > 0 && over <= 20);
    c.classList.toggle('danger', over > 20);
  }
  function setActive(key){
    activeKey = key;
    document.querySelectorAll('.ans-box').forEach(function(x){ x.classList.toggle('active', x.dataset.key===key); });
    document.querySelectorAll('.pq').forEach(function(x){ x.classList.toggle('hit', String(x.dataset.qid)===String(key).split('-')[0]); });
  }
  // 手写照片预览（自动压缩：长边1600px + JPEG 0.8，保证清晰前提下减小体积）
  function compressImg(file, cb){
    var img = new Image();
    img.onload = function(){
      var MAX = 1600;
      var w = img.naturalWidth, h = img.naturalHeight;
      var scale = Math.min(1, MAX / Math.max(w, h));
      var cw = Math.round(w * scale), ch = Math.round(h * scale);
      var cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      var ctx = cv.getContext('2d');
      // 修正 EXIF 方向：手机竖拍图片 orientation 由浏览器 image-orientation 处理
      try{ ctx.imageSmoothingQuality = 'high'; }catch(e){}
      ctx.drawImage(img, 0, 0, cw, ch);
      var out = cv.toDataURL('image/jpeg', 0.8);
      cb(out, Math.round(out.length * 3 / 4 / 1024));
    };
    img.src = URL.createObjectURL(file);
  }
  document.querySelectorAll('input[data-hw]').forEach(function(inp){
    inp.addEventListener('change', function(){
      var f = inp.files && inp.files[0];
      var box = document.getElementById('hw-'+inp.dataset.hw);
      if(!f){ return; }
      compressImg(f, function(dataUrl, kb){
        box.querySelector('img').src = dataUrl;
        box.style.display = 'flex';
        box.dataset.compressed = dataUrl;
        var note = box.querySelector('span');
        if(note) note.textContent = '已上传手写照片（自动压缩 ' + kb + 'KB）';
      });
    });
  });
  // 恢复进度
  if(restored){
    document.querySelectorAll('.bubble').forEach(function(b){
      if(state.ans[b.dataset.key]===b.dataset.opt) b.classList.add('on');
    });
    Object.keys(state.ans).forEach(function(k){
      var box = document.querySelector('.ans-box[data-key="'+k+'"]');
      if(box){ box.querySelector('textarea').value = state.ans[k]; updateCount(k); }
    });
  }

  /* ---------- 计时器（可隐藏，后台不停） ---------- */
  var timerEl = $('#etTimer'), peek = $('#timerPeek');
  var hiddenState = false;
  try{ hiddenState = localStorage.getItem('hm_timer_hidden')==='1'; }catch(e){}
  function applyHidden(){
    timerEl.style.display = hiddenState ? 'none' : 'flex';
    peek.style.display = hiddenState ? 'grid' : 'none';
  }
  $('#btnHide').addEventListener('click', function(){ hiddenState=true; applyHidden(); try{localStorage.setItem('hm_timer_hidden','1');}catch(e){} });
  peek.addEventListener('click', function(){ hiddenState=false; applyHidden(); try{localStorage.setItem('hm_timer_hidden','0');}catch(e){} });
  applyHidden();

  // 演示模式：直接渲染报告（截图/预览用）
  if(qs.get('demo')==='report'){
    Q.slice(0,4).forEach(function(q,i){ if(q.type==='choice') state.ans[q.key]=['C','A','B','C'][i%4]; });
    Q.forEach(function(q,i){ state.times[q.key]=40+i*17%160; });
    state.ans[Q[4].key]='测试作答：本文开头交代背景，为后文抒情铺垫。';
    state.times[Q[4].key]=512; state.remain=DURATION-5400; state.submitted=true;
    renderReport(false);
  }
  if(window.__showReport){ renderReport(false); }

  var last = Date.now();
  setInterval(function(){
    var now = Date.now();
    var dt = (now-last)/1000; last = now;
    if(state.submitted || !state.started) return;
    state.remain = Math.max(0, state.remain - dt);
    if(activeKey) state.times[activeKey] = (state.times[activeKey]||0) + dt;
    // 界面刷新
    $('#etRemain').textContent = fmt(state.remain);
    timerEl.classList.toggle('warn', state.remain < 15*60);
    var tEl = document.querySelector('[data-time="'+activeKey+'"]');
    if(tEl) tEl.textContent = fmt(state.times[activeKey]||0);
    if(state.remain <= 0){ doSubmit(true); }
  }, 1000);
  setInterval(persist, 10000);
  window.addEventListener('beforeunload', persist);
  document.addEventListener('visibilitychange', function(){ last = Date.now(); });

  /* ---------- 交卷 ---------- */
  var unanswered = function(){
    return Q.filter(function(q){
      var a = state.ans[q.key];
      return !a || !String(a).trim();
    }).length;
  };
  function applyReady(){
    var started = state.started || state.submitted || qs.get('demo')==='report';
    $('#sheetBody').classList.toggle('locked', !started);
    document.querySelectorAll('.ans-box textarea').forEach(function(t){ t.readOnly = !started; });
    document.querySelectorAll('.bubble').forEach(function(b){ b.disabled = !started; });
    var tip = document.querySelector('.ready-tip');
    if(started){ if(tip) tip.remove(); }
    else if(!tip){
      $('.sheet-head').insertAdjacentHTML('afterend',
        '<div class="ready-tip">这是就绪状态，可以先浏览整卷。<br>点击右上角「开始答卷」，计时开始后才可作答。</div>');
    }
    $('#btnStart').hidden = started;
    $('#btnSubmit').hidden = !started || state.submitted;
    $('#btnExit').textContent = started ? '退出' : '返回题库';
  }
  $('#btnStart').addEventListener('click', function(){
    state.started = true; persist(); applyReady();
    last = Date.now();
    var first = document.querySelector('.ans-box textarea') || document.querySelector('.bubble');
    if(first) first.focus && first.focus();
  });
  applyReady();
  $('#btnSubmit').addEventListener('click', function(){
    var n = unanswered();
    $('#confirmNote').textContent = n>0
      ? '还有 '+n+' 个作答点未作答，交卷后将按当前状态生成报告。'
      : '全部作答点已完成，交卷后生成时长与采分点报告。';
    $('#confirmMask').hidden = false;
  });
  $('#btnCancelSubmit').addEventListener('click', function(){ $('#confirmMask').hidden = true; });
  $('#btnGoSubmit').addEventListener('click', function(){ doSubmit(false); });
  $('#btnExit').addEventListener('click', function(){ location.href='tiku.html'; });

  function doSubmit(auto){
    if(state.submitted || !state.started) return;
    state.submitted = true;
    $('#confirmMask').hidden = true;
    persist();
    renderReport(auto);
  }

  /* ---------- 报告 ---------- */
  function secStats(){
    var map = {};
    Q.forEach(function(q){
      if(!map[q.sec]) map[q.sec] = {name:q.secName, time:0, score:0, got:0, full:0};
      map[q.sec].time += state.times[q.key]||0;
      map[q.sec].score += q.score||0;
      if(q.type==='choice'){
        map[q.sec].full += q.score||0;
        if(String(state.ans[q.key]||'').toUpperCase()===String(q.ref||'').toUpperCase()) map[q.sec].got += q.score||0;
      }
    });
    return map;
  }

  function renderReport(auto){
    $('#examArea').hidden = true;
    $('.exam-top').style.display = 'none';
    peek.style.display = 'none';
    var rep = $('#reportArea');
    rep.hidden = false;

    var stats = secStats();
    var choiceFull = 0, choiceGot = 0;
    Q.forEach(function(q){
      if(q.type==='choice'){
        choiceFull += q.score||0;
        if(String(state.ans[q.key]||'').toUpperCase()===String(q.ref||'').toUpperCase()) choiceGot += q.score||0;
      }
    });
    var used = DURATION - state.remain;

    var h2 = '<div class="rep-card"><h2>模考报告 · '+esc(M.full_name || paper.full_name || paper.title)+'</h2>'
      + '<div class="rep-score"><b>'+choiceGot+'</b><span>/ 客观题满分 '+choiceFull+' 分（主观题待采分点自查）</span></div>'
      + '<div class="rep-hint">用时 '+fmt(used)+'（限时 '+fmt(DURATION)+'）'
      + (auto ? '　·　已到时自动交卷' : '') + '<br>'
      + '客观题已自动判分；主观题与作文请展开每题的「参考答案与解析」逐条自查——采分点自动判分将在数据录入后开放。</div></div>';

    // 模块用时
    h2 += '<div class="rep-card"><h2>各模块用时分析</h2><div class="rep-bars">';
    Object.keys(stats).forEach(function(k){
      var s = stats[k];
      var suggest = DURATION * (s.score/150);  // 按分值占比的建议用时
      var pct = Math.min(100, Math.round(s.time/suggest*100));
      h2 += '<div class="row"><span>'+esc(s.name)+'</span>'
        + '<span class="rep-bar"><i class="'+(pct>130?'slow':'')+'" style="width:'+pct+'%"></i></span>'
        + '<span>'+fmt(s.time)+' / 建议 '+fmt(suggest)+'</span></div>';
    });
    h2 += '</div><div class="rep-hint" style="margin-top:8px">红色表示用时明显超过按分值估算的建议时长，可结合逐题明细定位耗时题目。</div></div>';

    // 逐题明细
    h2 += '<div class="rep-card"><h2>逐题明细</h2><table class="rep-table"><tr><th>题号</th><th>用时</th><th>我的作答</th><th>结果</th><th>参考答案与解析</th></tr>';
    Q.forEach(function(q){
      var t = state.times[q.key]||0;
      var a = state.ans[q.key];
      var ansTxt = q.type==='choice' ? (a?('选 '+a):'—') : ((a&&a.trim())?(esc(a.trim().slice(0,20))+(a.trim().length>20?'…':'')):'—');
      var res;
      if(q.type==='choice'){
        var ok = String(a||'').toUpperCase()===String(q.ref||'').toUpperCase();
        res = a ? (ok?'<span class="ok">✓ 正确</span>':'<span class="ng">✗ 错误</span>') : '<span class="wait">未作答</span>';
      } else {
        res = '<span class="wait">待自查</span>';
      }
      var ref = '';
      if(q.ref || q.analysis){
        ref = '<details class="ref"><summary>查看参考答案</summary><div class="ref-body">'
          + (q.ref?'<b>答案：</b>'+esc(q.ref)+'<br>':'') + esc(q.analysis||'') + '</div></details>';
      }
      h2 += '<tr><td>'+esc(q.qid)+(q.subIdx>=0?'.'+(q.subIdx+1):'')+'</td><td>'+fmt(t)+'</td><td>'+ansTxt+'</td><td>'+res+'</td><td>'+ref+'</td></tr>';
    });
    h2 += '</table></div>';

    /* ---------- 主观题自动初评（采分点判定引擎 v1.1：按句判定+剔除纯识别子句防串扰） ---------- */
    function rubricGrade(rb, ansText){
      var t = String(ansText||'').trim();
      var out = {total:0, full:rb.full||0, pairs:[], review:[]};
      var EMPTY = rb.pairs.map(function(p){return {name:p.name, id:0, an:0, hits:[], ev:[], review:false, empty:true};});
      if(t.length < 10){ out.pairs = EMPTY; return out; }
      var sents = t.split(/[。！？；;\n]+/).map(function(s){ return s.trim(); }).filter(function(s){ return s.length > 0; });
      var META_RE = /比作|比喻|喻为|喻作|如同|好像|仿佛|像/;
      function inAll(w, s){ return s.indexOf(w) > -1; }
      /* 判断子句是否为“纯识别子句”：该子句同时含本体与喻体（任一对） */
      var idClauses = {};   /* 句索引 -> [识别子句文本] */
      rb.pairs.forEach(function(p){
        var idSent = null;
        for(var i = 0; i < sents.length; i++){
          var s = sents[i];
          if((p.identify.tenor||[]).some(function(w){return inAll(w,s);})
            && (p.identify.vehicle||[]).some(function(w){return inAll(w,s);})
            && META_RE.test(s)){ idSent = i; break; }
        }
        var idScore = idSent === null ? 0 : 1;
        var hits = [], ev = [], anScore = 0, review = false;
        if(idSent !== null){
          /* 分析窗口 = 该句中剔除“本体+喻体共现”的纯识别子句后的剩余文本 */
          var subs = sents[idSent].split(/[，,、]+/).filter(function(c){ return c.trim().length > 0; });
          var win = subs.filter(function(c){
            var pureId = (p.identify.tenor||[]).some(function(w){return inAll(w,c);}) && (p.identify.vehicle||[]).some(function(w){return inAll(w,c);});
            return !pureId;
          }).join('，');
          hits = (p.themes||[]).filter(function(w){ return inAll(w, win); });
          ev = (p.evidence||[]).filter(function(w){ return inAll(w, win); });
          if(hits.length && ev.length){ anScore = 1; }
          else if(hits.length && !ev.length){ review = true; }
        }
        out.total += idScore + anScore;
        if(review) out.review.push(p.name + '（意义分析表述与采分点差异较大，待复核）');
        out.pairs.push({name:p.name, id:idScore, an:anScore, hits:hits, ev:ev, review:review,
          empty: idScore === 0 && hits.length === 0});
      });
      return out;
    }
    /* 所有主观题：机考初评（如已配置采分数据）+ 参考答案 + 判分标准 + 自评收集 */
    var subj = Q.filter(function(q){ return q.type==='subjective'; });
    if(subj.length){
      subj.forEach(function(q){
        var ans = state.ans[q.key]||'';
        var rh = '<div class="rep-card"><h2>第 '+esc(q.qid)+' 题（'+(q.score||0)+' 分）· 参考答案与判分标准</h2>';
        /* 机考初评：仅对已配置 rubric 且有作答的题展示 */
        if(q.rubric && ans.trim()){
          var res = rubricGrade(q.rubric, ans);
          rh += '<div class="rep-hint" style="margin-bottom:10px"><b>机考初评：'+res.total+'/'+res.full+' 分</b>（判定口径：比喻识别每条 1 分；意义分析每条 1 分，表述与参考类似即可并结合原文验证；不确定处标记门主讲评）</div>';
          rh += '<table class="rep-table"><tr><th>采分对</th><th>比喻识别</th><th>意义分析</th><th>命中内容</th></tr>';
          res.pairs.forEach(function(p){
            rh += '<tr><td>'+esc(p.name)+'</td>'
              + '<td>'+(p.id ? '<span class="rk-ok">✓ '+p.id+'分</span>' : (p.empty ? '— 未涉及' : '<span class="rk-no">✗ 0</span>'))+'</td>'
              + '<td>'+(p.an ? '<span class="rk-ok">✓ '+p.an+'分</span>' : (p.review ? '<span class="rk-review">⏳ 待复核</span>' : (p.empty ? '—' : '<span class="rk-no">✗ 0</span>')))+'</td>'
              + '<td class="rk-hits">'+esc((p.hits.concat(p.ev).slice(0,6)).join('、') || '—')+'</td></tr>';
          });
          rh += '</table>';
          if(res.review.length){
            rh += '<div class="rep-hint rk-warn">⏳ '+res.review.join('；')+'——建议门主讲评</div>';
          }
        }
        /* 参考答案 */
        if(q.ref){
          rh += '<div class="rk-sec"><b>参考答案</b><div class="rk-ref">'+esc(q.ref)+'</div></div>';
        }
        /* 判分标准 */
        var std = '';
        if(q.rubric && q.rubric.mode === 'any'){ std = '答满要点即得满分；意思对即可，有理有据的其他角度可酌情给分。'; }
        else if(q.rubric){ std = '要点识别与内容分析分别计分；表述与参考类似即可，须结合原文；拿不准的要点标记门主讲评。'; }
        else { std = '对照参考答案逐点自查：命中要点并分析到位即给分；表述类似即可，不要求逐字一致；拿不准的标记门主讲评。'; }
        rh += '<div class="rk-sec"><b>参考判分标准</b><div class="rk-ref">'+esc(std)+'</div></div>';
        /* 自评收集 */
        var full = q.rubric ? (q.rubric.full||q.score||0) : (q.score||0);
        var sg = state.selfGrade[q.key] || {};
        rh += '<div class="rk-sec"><b>对照参考，你的得分</b>';
        if(full > 10){
          var sgVal = sg.review ? '' : (typeof sg.score === 'number' ? sg.score : '');
          rh += '<div class="sg-row"><input type="number" class="sg-num" data-key="'+esc(q.key)+'" data-max="'+full+'" min="0" max="'+full+'" placeholder="0-'+full+'" value="'+sgVal+'"><button type="button" class="sg-btn sg-review'+(sg.review?' sg-on':'')+'" data-key="'+esc(q.key)+'" data-sg="review">⏳ 建议门主讲评</button><span class="sg-cap">（满分 '+full+' 分，填入你的自评分）</span></div>';
        } else {
          rh += '<div class="sg-row" data-key="'+esc(q.key)+'">';
          for(var g0=0; g0<=full; g0++){
            rh += '<button type="button" class="sg-btn'+(sg.score===g0?' sg-on':'')+'" data-key="'+esc(q.key)+'" data-sg="'+g0+'">'+g0+'</button>';
          }
          rh += '<button type="button" class="sg-btn sg-review'+(sg.review?' sg-on':'')+'" data-key="'+esc(q.key)+'" data-sg="review">⏳ 建议门主讲评</button></div>';
        }
        rh += '<div class="rep-hint">你的自评会与作答一起记录，用于完善机考判分准确度。</div></div></div>';
        h2 += rh;
      });
      h2 += '<div class="rep-hint" style="text-align:center">初评与自评仅供参考，如有疑问可给狐门主留言申请门主诊断。</div>';
    }

    h2 += '<div class="rep-card"><h2>导出与分享</h2>'
      + '<div class="rep-hint" style="margin-bottom:12px">做题记录包含逐题用时与作答内容，可作为学习档案留存；分享战报卡功能即将上线。</div>'
      + '<div class="rep-actions">'
      + '<button class="primary" id="btnExport">导出做题记录（JSON）</button>'
      + '<button id="btnCopy">复制报告摘要</button>'
      + '<button id="btnAgain">重新作答本卷</button>'
      + '<button id="btnBack">返回题库</button>'
      + '</div></div>';
    rep.innerHTML = h2;

    /* 自评估分（事件委托） */
    rep.addEventListener('click', function(e){
      var num = e.target.closest('.sg-num');
      if(num){
        var k2 = num.getAttribute('data-key'), mx = parseInt(num.getAttribute('data-max'),10)||0;
        var v = parseInt(num.value, 10);
        if(!isNaN(v) && v >= 0 && v <= mx){ state.selfGrade[k2] = { score:v }; persist(); }
        return;
      }
      var b = e.target.closest('.sg-btn');
      if(!b) return;
      var key = b.getAttribute('data-key'), val = b.getAttribute('data-sg');
      if(val === 'review'){ state.selfGrade[key] = { review:true }; }
      else { state.selfGrade[key] = { score: parseInt(val,10) }; }
      persist();
      var row = b.closest('.sg-row');
      row.querySelectorAll('.sg-btn').forEach(function(x){ x.classList.remove('sg-on'); });
      b.classList.add('sg-on');
    });

    $('#btnExport').addEventListener('click', function(){
      var times = {};
      Object.keys(state.times).forEach(function(k){ times[k] = Math.round(state.times[k]); });
      var data = {
        paper_id: paperId, paper_title: paper.title, submitted_at: new Date().toISOString(),
        used_seconds: Math.round(used), remain_seconds: Math.round(state.remain),
        objective_score: choiceGot, objective_full: choiceFull,
        answers: state.ans, times_seconds: times, self_grade: state.selfGrade
      };
      var blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '模考记录_' + paperId + '_' + Date.now() + '.json';
      a.click();
    });
    $('#btnCopy').addEventListener('click', function(){
      var txt = '【模考报告】'+(paper.meta && paper.meta.full_name||'')+'\n客观题：'+choiceGot+'/'+choiceFull+' 分\n总用时：'+fmt(used);
      navigator.clipwriteText ? navigator.clipwriteText(txt) : navigator.clipboard.writeText(txt);
      this.textContent = '已复制 ✓';
    });
    $('#btnAgain').addEventListener('click', function(){
      try{ localStorage.removeItem(STORE_KEY); }catch(e){}
      location.reload();
    });
    $('#btnBack').addEventListener('click', function(){ location.href='tiku.html'; });
  }
})();
