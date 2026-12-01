
const key = 'power-plant-recall-2026-v1';
const root = document.getElementById('app');
const chapterNames = ['发电厂与变电站','导体发热与电动力','电弧与断路器','电气主接线','厂用电','电气设备选择'];
const chapterNumbers = ['一','二','三','四','五','六'];
const dateFormat = new Intl.DateTimeFormat('zh-CN',{timeZone:'UTC',month:'long',day:'numeric'});
const empty = () => ({start:null,cards:{},days:{}});
let state = empty();
let session = null;
let filters = {chapter:'0',mode:'all',format:'auto',query:''};
let storageWorks = true;
try {
  const data = JSON.parse(localStorage.getItem(key));
  if (data && data.cards && data.days) state = data;
} catch {
  storageWorks = false;
}
function save() {
  try {
    localStorage.setItem(key,JSON.stringify(state));
  } catch {
    storageWorks = false;
  }
  if (!storageWorks) document.getElementById('storage-label').textContent = '当前浏览器无法保存进度';
}
function e(value) {
  return String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
}
function dateText(day) {
  return dateFormat.format(new Date(day * 86400000));
}
function chapterText(q) {
  return '第' + chapterNumbers[q.chapter - 1] + '章 · 第 ' + q.number + ' 题';
}
function total(summary) {
  return (summary?.fresh ?? 0) + (summary?.review ?? 0);
}
function dayStrip(today, day) {
  return Array.from({length:finalDay},(_,index) => {
    const n = index + 1;
    const count = state.start == null ? 0 : total(state.days[state.start + index]);
    const cls = n === day ? ' now' : count ? ' done' : '';
    return '<span class="day'+cls+'" aria-label="第 '+n+' 天'+(count?'，已练 '+count+' 题':'')+'">'+n+'</span>';
  }).join('');
}
function todaysPage() {
  const today = calendarDay();
  const day = planDay(state,today);
  const {fresh,due,bonus} = workForDay(state,today);
  const done = total(state.days[today]);
  const remaining = fresh.length + due.length + bonus.length;
  const seen = Object.keys(state.cards).length;
  const mastered = Object.values(state.cards).filter(item => item.streak >= 3).length;
  const summary = state.start == null
    ? '新题先做选择，复习时独立填空。'
    : remaining ? '今天还有 '+remaining+' 题，已完成 '+done+' 题。' : '今日安排已完成。下次打开时会更新到期题目。';
  root.innerHTML =
    '<section class="hero"><div class="day-label">'+(day > finalDay ? '间隔复习 · '+dateText(today) : '第 '+day+' / '+finalDay+' 天 · '+dateText(today))+'</div>'+
    '<h1>发电厂电气填空复习</h1><p>'+summary+'</p>'+
    (remaining ? '<button class="btn" id="begin">'+(done ? '继续今日练习' : '开始今日练习')+'</button>' : '<a class="btn" href="#bank">打开题库</a>')+'</section>'+
    '<div class="stats"><div class="stat"><span>待学新题</span><strong>'+fresh.length+'</strong></div>'+
    '<div class="stat"><span>到期复习</span><strong>'+due.length+'</strong></div>'+
    '<div class="stat"><span>强化复习</span><strong>'+bonus.length+'</strong></div></div>'+
    '<div class="columns"><section class="panel"><div class="row"><h2>题库进度</h2><span class="muted">'+seen+' / '+BANK.length+' 已练</span></div>'+
    '<div class="progress" role="progressbar" aria-label="已练题目" aria-valuenow="'+seen+'" aria-valuemin="0" aria-valuemax="'+BANK.length+'"><span style="width:'+100*seen/BANK.length+'%"></span></div>'+
    '<p class="muted">已掌握 '+mastered+' 题 · 连续答对 3 次计为掌握</p><ul class="chapter-list">'+
    chapterNames.map((name,i) => {
      const group = BANK.filter(q=>q.chapter===i+1);
      return '<li class="row"><a class="plain-link" href="#bank" data-chapter="'+(i+1)+'">第'+chapterNumbers[i]+'章 '+name+'</a><span class="muted">'+group.filter(q=>state.cards[q.id]).length+' / '+group.length+'</span></li>';
    }).join('')+'</ul></section>'+
    '<section class="panel"><h2>14 天复习计划</h2><div class="days">'+dayStrip(today,day)+'</div>'+
    '<p class="muted">新题用选择题学习，到期题与薄弱题用填空复习。</p>'+
    '<a class="plain-link" href="#plan">查看每日安排</a></section></div>';
  document.getElementById('begin')?.addEventListener('click', beginToday);
}
function beginToday() {
  const today = calendarDay();
  state.start ??= today;
  const {fresh,due,bonus} = workForDay(state,today);
  const summary = state.days[today] ??= {fresh:0,review:0,correct:0};
  summary.bonus ??= bonus.map(q=>q.id);
  save();
  const queue = [];
  for (let i=0;i<Math.max(fresh.length,Math.ceil(due.length/2));i+=1) {
    queue.push(...due.slice(i*2,i*2+2).map(card=>({card,label:'到期复习'})));
    if (fresh[i]) queue.push({card:fresh[i],label:'新题'});
  }
  queue.push(...bonus.map(card=>({card,label:'强化复习'})));
  beginSession(queue,'today');
}
function planPage() {
  const today = calendarDay();
  const start = state.start ?? today;
  const day = planDay(state,today);
  root.innerHTML = '<header class="page-head"><h1 class="page-title">14 天计划</h1><p class="muted">'+(state.start==null?'开始第一次每日练习后，按北京时间确定第 1 天。':'复习周期 '+dateText(start)+' 至 '+dateText(start+13)+' · 北京时间')+'</p></header>'+
  '<div class="columns"><section class="panel"><table class="plan-table"><thead><tr><th scope="col">天数</th><th scope="col">日期</th><th scope="col">安排</th><th scope="col">已练</th></tr></thead><tbody>'+
  Array.from({length:finalDay},(_,i) => {
    const count = Math.min(perDay,BANK.length-i*perDay);
    const action = i<newDays ? count+' 道新题'+(i?'＋到期复习':'') : '到期＋强化复习';
    const n = total(state.days[start+i]);
    return '<tr'+(i+1===day?' class="active"':'')+'><td>第 '+(i+1)+' 天</td><td>'+dateText(start+i)+'</td><td>'+action+'</td><td>'+(n ? n+' 题' : i+1<=day && state.start!=null?'0 题':'待开始')+'</td></tr>';
  }).join('')+'</tbody></table></section>'+
  '<section class="panel"><h2>复习间隔</h2><div class="labels">'+intervals.map(n=>'<span class="chip">'+n+' 天</span>').join('')+'</div>'+
  '<p style="margin-top:13px">每次到期答对，下一轮依次延长至 1、2、4、7 天。答错或看答案的题进错题队列，次日再考。</p>'+
  '<p class="muted">漏练的题自动顺延。两周结束后，仍可继续复习到期题。</p><a class="plain-link" href="#today">回到今日练习</a></section></div>';
}
function bankPage() {
  root.innerHTML = '<header class="page-head"><h1 class="page-title">题库与错题</h1><p class="muted">'+BANK.length+' 道考纲原题，可自选练习题型。</p></header>'+
  '<section class="panel"><div class="filters"><label><span>章节 </span><select id="chapter">'+
  '<option value="0">全部章节</option>'+chapterNames.map((name,i)=>'<option value="'+(i+1)+'">第'+chapterNumbers[i]+'章 '+name+'</option>').join('')+'</select></label>'+
  '<label><span>状态 </span><select id="mode"><option value="all">全部</option><option value="weak">待重练错题</option><option value="unseen">未练</option><option value="mastered">已掌握</option></select></label>'+
  '<label><span>练习题型 </span><select id="format"><option value="auto">自动（新题选择，已练填空）</option><option value="fill">填空题</option><option value="choice">选择题</option></select></label>'+
  '<input id="query" type="search" aria-label="搜索题干或题号" placeholder="搜索题干或题号，如 4-15"></div>'+
  '<div class="row bank-status"><span class="muted" id="bank-count" role="status"></span><button class="btn" id="practice-list">练习筛选结果</button></div><div id="bank-list"></div></section>';
  for (const name of Object.keys(filters)) {
    const field = document.getElementById(name);
    field.value = filters[name];
    field.addEventListener(name==='query'?'input':'change',() => {
      filters[name] = field.value;
      renderBankList();
    });
  }
  renderBankList();
}
function renderBankList() {
  const query = filters.query.trim().toLowerCase();
  const list = BANK.filter(q => {
    const item = state.cards[q.id];
    return (filters.chapter==='0' || +filters.chapter===q.chapter) &&
      (filters.mode==='all' || (filters.mode==='weak' && item?.weak) || (filters.mode==='unseen' && !item) || (filters.mode==='mastered' && item?.streak>=3)) &&
      (!query || q.id===query || q.parts.join(' ').toLowerCase().includes(query));
  });
  document.getElementById('bank-count').textContent = list.length+' 题';
  const practice = document.getElementById('practice-list');
  practice.disabled = !list.length;
  const label = filters.mode==='weak' ? '错题复练' : '题库练习';
  practice.onclick = () => beginSession(list.map(card=>({card,label})),'bank',filters.format);
  const container = document.getElementById('bank-list');
  container.innerHTML = list.length ? list.map(q => {
    const item = state.cards[q.id];
    const status = !item ? '未练' : item.weak ? '待重练' : item.streak>=3 ? '已掌握' : '已练';
    return '<article class="row bank-item"><div class="summary"><strong>'+chapterText(q)+'</strong> <span class="chip'+(item?.weak?' weak':'')+'">'+status+'</span>'+
    '<p class="muted">'+e(q.parts.join('＿'))+'</p></div><button class="btn secondary" data-question="'+q.id+'" aria-label="练习'+chapterText(q)+'">练习</button></article>';
  }).join('') : '<p class="muted">当前筛选没有题目。</p>';
  container.onclick = event => {
    const id = event.target.dataset.question;
    if (id) beginSession([{card:list.find(q=>q.id===id),label}],'bank',filters.format);
  };
}
function shuffleChapterQuestions(queue) {
  const positionsByChapter = new Map();
  queue.forEach(({card}, index) => {
    if (!positionsByChapter.has(card.chapter)) positionsByChapter.set(card.chapter,[]);
    positionsByChapter.get(card.chapter).push(index);
  });
  const shuffled = [...queue];
  for (const positions of positionsByChapter.values()) {
    for (let i = positions.length - 1; i > 0; i -= 1) {
      const a = positions[i];
      const b = positions[Math.floor(Math.random() * (i + 1))];
      [shuffled[a],shuffled[b]] = [shuffled[b],shuffled[a]];
    }
    if (positions.length > 1 && positions.every(i => shuffled[i] === queue[i])) {
      const [a,b] = positions;
      [shuffled[a],shuffled[b]] = [shuffled[b],shuffled[a]];
    }
  }
  return shuffled;
}
function beginSession(queue,from,format='auto') {
  if (!queue.length) return;
  const prepared = queue.map(item => ({
    ...item,
    options: (format==='choice' || (format==='auto' && !state.cards[item.card.id]))
      ? learningOptions(item.card) : null,
  }));
  session = {queue:shuffleChapterQuestions(prepared),from,index:0,correct:0,incorrect:0,result:null};
  exercisePage();
  window.scrollTo(0,0);
}
function learningOptions(card) {
  return card.answers.map(([answer],index) => {
    const options = [answer,...DISTRACTORS[card.id][index]];
    for (let i=options.length-1;i>0;i-=1) {
      const j = Math.floor(Math.random()*(i+1));
      [options[i],options[j]] = [options[j],options[i]];
    }
    return options;
  });
}
function renderChoices(q, options, result) {
  return options.map((choices,i) => {
    const answer = q.answers[i][0];
    const selected = result?.inputs[i];
    return '<fieldset class="choice-group"><legend>第 '+(i+1)+' 空</legend><div class="choice-options">'+
      choices.map((option,j) => {
        const status = result && option===answer ? ' correct' : result && option===selected ? ' incorrect' : '';
        const state = result ? ' disabled'+(option===selected?' checked':'') : '';
        return '<label class="choice'+status+'"><input type="radio" name="blank'+i+'" value="'+e(option)+'"'+state+'>'+
          '<span class="choice-key">'+String.fromCharCode(65+j)+'</span><span>'+e(option)+
          (status?'<span class="choice-status">'+(status===' correct'?'正确答案':'所选答案有误')+'</span>':'')+'</span></label>';
      }).join('')+'</div></fieldset>';
  }).join('');
}
function exercisePage() {
  const {queue,index,from} = session;
  if (index===queue.length) {
    root.innerHTML = '<section class="panel exercise"><h1 class="page-title">本轮练习完成</h1>'+
    '<p>答对 '+session.correct+' / '+queue.length+' 题。'+(session.incorrect?'有 '+session.incorrect+' 题已加入错题队列。':'')+'</p>'+
    '<div class="actions"><button class="btn" id="leave">'+(from==='bank'?'返回题库':'返回今日练习')+'</button>'+
    (session.incorrect?'<button class="btn secondary" id="wrong">查看错题</button>':'')+'</div></section>';
    document.getElementById('leave').onclick = leave;
    document.getElementById('wrong')?.addEventListener('click', () => {
      filters.mode = 'weak'; filters.chapter='0'; filters.query='';
      session = null;
      if (location.hash==='#bank') render(); else location.hash='bank';
    });
    root.querySelector('.page-title').setAttribute('tabindex','-1');
    root.querySelector('.page-title').focus();
    return;
  }
  const {card:q,label,options} = queue[index];
  const result = session.result;
  const stem = q.parts.map((part,i) => {
    if (i === q.answers.length) return e(part);
    const status = result ? (result.perBlank[i] ? 'correct' : 'incorrect') : '';
    const labelText = '第 '+(i+1)+' 空'+(result ? (result.perBlank[i]?'，正确':'，错误') : '');
    if (options) {
      return e(part)+'<span class="choice-blank '+status+'" aria-label="'+labelText+'">'+(i+1)+'</span>';
    }
    return e(part)+'<input class="blank'+(status?' '+status:'')+'" name="blank'+i+'" type="text" aria-label="'+labelText+'" spellcheck="false" enterkeyhint="'+(i+1===q.answers.length?'done':'next')+'"'+
      (result?' readonly value="'+e(result.inputs[i])+'" aria-invalid="'+!result.perBlank[i]+'"':'')+'>';
  }).join('');
  const figure = q.figure ? '<figure class="figure"><img alt="第'+q.number+'题考纲原图" src="./'+q.figure+'"><figcaption>考纲原图</figcaption></figure>' : '';
  root.innerHTML = '<section class="exercise"><div class="row topline"><button class="text-btn" id="leave">'+(from==='bank'?'返回题库':'返回今日练习')+'</button><span class="muted">本轮 '+(index+1)+' / '+queue.length+'</span></div>'+
  '<div class="panel"><div class="labels"><span class="chip">'+label+' · '+(options?'选择题':'填空题')+'</span><span class="muted">'+chapterText(q)+'</span>'+(q.note?'<span class="chip weak">考纲校注</span>':'')+'</div>'+
  '<div class="progress" role="progressbar" aria-label="本轮进度" aria-valuemin="0" aria-valuemax="'+queue.length+'" aria-valuenow="'+index+'"><span style="width:'+index*100/queue.length+'%"></span></div>'+
  '<form id="answer-form" autocomplete="off"><div class="stem">'+stem+'</div>'+figure+(options?renderChoices(q,options,result):'')+
  (result ? feedback(q,result,!options) : '<div class="actions"><button class="btn" type="submit">确定</button><button class="btn secondary" id="reveal" type="button">想不出，查看答案</button></div><p id="form-hint" class="muted" role="status" style="margin-top:12px"></p>')+'</form></div></section>';
  document.getElementById('leave').onclick = () => {
    if (session.result) commitResult(session.result.correct);
    session = null;
    render();
  };
  const form = document.getElementById('answer-form');
  if (result) {
    document.getElementById('next').onclick = () => next(result.correct);
    document.getElementById('override')?.addEventListener('click', () => next(true));
    document.getElementById('next').focus({preventScroll:true});
  } else {
    form.onsubmit = event => {event.preventDefault(); check(false);};
    const blanks = Array.from(form.querySelectorAll('input.blank'));
    form.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
      const index = blanks.indexOf(event.target);
      if (index === -1) return;
      event.preventDefault();
      if (event.repeat) return;
      const nextBlank = blanks[index+1];
      if (nextBlank) nextBlank.focus();
      else form.requestSubmit();
    });
    document.getElementById('reveal').onclick = () => check(true);
  }
  function check(revealed) {
    const data = new FormData(form);
    const inputs = q.answers.map((_,i)=>String(data.get('blank'+i)??'').trim());
    if (!revealed && options && inputs.includes('')) {
      const missing = inputs.indexOf('');
      document.getElementById('form-hint').textContent = '请选择第 '+(missing+1)+' 空的答案。';
      form.querySelector('input[name="blank'+missing+'"]').focus();
      return;
    }
    if (!revealed && !inputs.some(Boolean)) {
      document.getElementById('form-hint').textContent = '请至少填一空，或点击「想不出，查看答案」。';
      form.elements[0].focus();
      return;
    }
    const perBlank = checkAnswers(q,inputs);
    session.result = {inputs,perBlank,correct:!revealed && perBlank.every(Boolean),revealed,recorded:false};
    if (options || session.result.correct || revealed || !inputs.every(Boolean)) commitResult(session.result.correct);
    exercisePage();
    document.querySelector('.stem').scrollIntoView({block:'nearest'});
  }
}
function feedback(q,result,allowOverride) {
  const count = result.perBlank.filter(Boolean).length;
  return '<div class="feedback" id="answer-feedback" role="status"><strong class="'+(result.correct?'ok':'warn')+'">'+
  (result.correct?'全部答对':result.revealed?'参考答案':'匹配 '+count+' / '+q.answers.length+' 空')+'</strong><ol>'+
  q.answers.map((a,i)=>'<li><span class="'+(result.perBlank[i]?'ok':'warn')+'">'+(result.perBlank[i]?'✓':'·')+'</span> '+e(a[0])+
  (q.answerImages?.[i]?'<img class="formula" src="./'+q.answerImages[i]+'" alt="'+e(a[0])+'">':'')+'</li>').join('')+'</ol>'+
  (q.note?'<div class="note">'+e(q.note)+'</div>':'')+
  (allowOverride && !result.correct && !result.revealed && result.inputs.every(Boolean)?'<div class="muted">如果你填的表述与参考答案等义，可手动计对。</div>':'')+
  '</div><div class="actions"><button class="btn" id="next" type="button">'+(session.index+1===session.queue.length?'查看本轮结果':'下一题')+'</button>'+
  (allowOverride && !result.correct && !result.revealed && result.inputs.every(Boolean)?'<button class="btn secondary" id="override" type="button">等义答案，计对</button>':'')+'</div>';
}
function commitResult(correct) {
  if (!session?.result || session.result.recorded) return;
  const q = session.queue[session.index].card;
  const today = calendarDay();
  state.start ??= today;
  recordAnswer(state,q.id,today,correct,true);
  session.result.recorded = true;
  save();
}
function next(correct) {
  commitResult(correct);
  if (correct) session.correct += 1; else session.incorrect += 1;
  session.index += 1;
  session.result = null;
  exercisePage();
  window.scrollTo(0,0);
}
function leave() {
  session = null;
  render();
  window.scrollTo(0,0);
}
function render() {
  const route = ['plan','bank'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
  for (const a of document.querySelectorAll('[data-tab]')) {
    if (a.dataset.tab === route) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if (route==='plan') planPage();
  else if (route==='bank') bankPage();
  else todaysPage();
}
root.addEventListener('click', event => {
  const a = event.target.closest('[data-chapter]');
  if (a) filters = {...filters,chapter:a.dataset.chapter,mode:'all',query:''};
});
window.addEventListener('hashchange', () => {
  if (session?.result) commitResult(session.result.correct);
  session = null;
  render();
  window.scrollTo(0,0);
});
window.addEventListener('pagehide', () => {
  if (session?.result) commitResult(session.result.correct);
});
if (!storageWorks) document.getElementById('storage-label').textContent = '当前浏览器无法保存进度';
render();

