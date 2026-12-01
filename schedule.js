const intervals = [1, 2, 4, 7];
const finalDay = 14;
const newDays = 10;
const perDay = Math.ceil(BANK.length / newDays);
const shanghai = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'});
function calendarDay(date = new Date()) {
  const p = Object.fromEntries(shanghai.formatToParts(date).map(({type, value}) => [type,value]));
  return Date.UTC(+p.year,+p.month-1,+p.day) / 86400000;
}
function normalize(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[～〜~–—−至到]/g,'-').replace(/[°º]c|摄氏度/g,'℃')
    .replace(/[″“”]/g,'"').replace(/[′‘’]/g,"'")
    .replace(/[\s、，,。；;（）()「」【】_]/g,'');
}
function checkAnswers(card, inputs) {
  const matches = (value, index) => card.answers[index].some(a => normalize(a) === normalize(value));
  const result = inputs.map(matches);
  for (const group of card.groups ?? []) {
    const indexes = group.map(i => i - 1);
    const assigned = new Map();
    function assign(i, visited) {
      for (const j of indexes) {
        if (visited.has(j) || !matches(inputs[i],j)) continue;
        visited.add(j);
        if (!assigned.has(j) || assign(assigned.get(j),visited)) {
          assigned.set(j,i);
          return true;
        }
      }
      return false;
    }
    for (const i of indexes) result[i] = assign(i,new Set());
  }
  return result;
}
function planDay(state, today) {
  return state.start == null ? 1 : Math.max(1,today - state.start + 1);
}
function workForDay(state, today) {
  const day = planDay(state,today);
  const fresh = BANK.filter((q,i) => i < day * perDay && !state.cards[q.id]);
  const due = BANK.filter(q => {
    const item = state.cards[q.id];
    return item && item.due <= today && item.last !== today;
  }).sort((a,b) => state.cards[a.id].due - state.cards[b.id].due);
  const dueIds = new Set(due.map(q => q.id));
  const review = day > newDays && day <= finalDay
    ? (state.days[today]?.bonus ?? BANK.filter(q => {
      const item = state.cards[q.id];
      return item && item.last < today && !dueIds.has(q.id);
    }).sort((a,b) => {
      const x = state.cards[a.id];
      const y = state.cards[b.id];
      return (x.streak - y.streak) || (y.errors - x.errors) || (x.last - y.last);
    }).slice(0,8).map(q => q.id))
    : [];
  const bonus = review.filter(id => state.cards[id]?.last !== today && !dueIds.has(id)).map(id => BANK.find(q=>q.id===id)).filter(Boolean);
  return {fresh,due,bonus};
}
function recordAnswer(state,id,today,correct,counts) {
  const previous = state.cards[id];
  const newCard = !previous;
  const firstToday = previous?.last !== today;
  const item = previous ?? {streak:0,errors:0};
  if (!correct) {
    if (firstToday || !item.weak) item.errors += 1;
    item.streak = 0;
    item.weak = true;
    item.due = today + 1;
  } else if (newCard || item.weak || (firstToday && item.due <= today)) {
    item.due = today + intervals[Math.min(item.streak,intervals.length-1)];
    item.streak += 1;
    item.weak = false;
  }
  item.last = today;
  state.cards[id] = item;
  const summary = state.days[today] ??= {fresh:0,review:0,correct:0};
  if (firstToday && counts) {
    summary[newCard ? 'fresh' : 'review'] += 1;
    if (correct) summary.correct += 1;
  }
}

