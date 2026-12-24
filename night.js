// One scripted night. Nothing here talks to a server: every reply is written below or in the page.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var body = document.body;

  /* A quick double tap must not press whatever just moved under the finger. */
  var tap = { at: -1e4, x: 0, y: 0, on: null };
  document.addEventListener('click', function (e) {
    var control = e.target.closest('a, button');
    if (!control || !e.detail) return; // a keyboard press has no position
    var again = e.timeStamp - tap.at < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
    if (again && control !== tap.on) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    tap = { at: e.timeStamp, x: e.clientX, y: e.clientY, on: control };
  }, true);

  /* ---------- what the visitor has done ---------- */
  var S = { auto: true, a: null, b: null, c: null, offer: null, day: 2, chase: null, due: null, note: null, submit: null };
  var order = [];
  var stamp = {};
  function did(key, value, time) {
    if (order.indexOf(key) < 0) order.push(key);
    S[key] = value;
    stamp[key] = time || format(now[scene(key)]);
    hold();
    brief();
  }
  function scene(key) { return { a: 1, b: 1, c: 1, offer: 2, due: 4, note: 4, submit: 4 }[key]; }

  function say(text) { $('#live').textContent = ''; setTimeout(function () { $('#live').textContent = text; }, 30); }
  function on(el, yes) { el.classList.toggle('on', yes !== false); }
  function focus(el) { if (el) el.focus({ preventScroll: true }); }
  function ready(n) { $('[data-go="' + n + '"]').classList.add('ready'); }

  /* ---------- a run of steps that can always be finished at once ---------- */
  var runs = {};
  function play(name, steps) {
    finish(name);
    var run = runs[name] = { steps: steps.slice(), timer: 0 };
    (function next() {
      while (run.steps.length) {
        var wait = still.matches ? 0 : run.steps[0][0];
        if (wait) { run.timer = setTimeout(function () { run.steps.shift()[1](false); next(); }, wait); return; }
        run.steps.shift()[1](still.matches);
      }
      if (runs[name] === run) delete runs[name];
    })();
  }
  function finish(name) {
    var run = runs[name];
    if (!run) return;
    delete runs[name];
    clearTimeout(run.timer);
    while (run.steps.length) run.steps.shift()[1](true);
  }

  /* ---------- the clock: minutes since noon, so the night only moves forward ---------- */
  var now = { 1: 707, 2: 740, 4: 1068, 5: 1140 };
  var shown = 707, target = 707, ticking = 0, current = 1;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dayName(d) { return DAYS[d % 7]; } // March 2 is a Tuesday in this story
  function shortDay(d) { return dayName(d).slice(0, 3) + ' Mar ' + d; }
  function format(m) {
    m = Math.round(m);
    var h = Math.floor(m / 60) % 12 || 12;
    var pm = Math.floor(m / 720) % 2 === 0;
    return h + ':' + ('0' + m % 60).slice(-2) + (pm ? ' PM' : ' AM');
  }
  function paint() {
    var text = current === 3 ? shortDay(S.day) : format(shown);
    if ($('#clock').textContent !== text) $('#clock').textContent = text;
  }
  var last = 0;
  function tick(at) {
    var gap = target - shown;
    if (Math.abs(gap) < 0.6 || still.matches) { shown = target; ticking = 0; paint(); return; }
    shown += gap * (1 - Math.exp(-Math.max(at - last, 8) / 80)); last = at; paint();
    ticking = requestAnimationFrame(tick);
  }
  function setClock(m) { target = m; if (!ticking) { last = performance.now(); ticking = requestAnimationFrame(tick); } }
  function pass(n, minutes) {
    now[n] += minutes;
    $$('[data-clock="' + n + '"]').forEach(function (c) { c.textContent = format(now[n]); });
    if (current === n) setClock(now[n]);
  }

  /* ---------- the sky and the clock follow the page ---------- */
  var scenes = $$('.scene'), dawn = $('#dawn'), queued = false;
  function look() {
    queued = false;
    var line = window.innerHeight * 0.42;
    var n = 1;
    scenes.forEach(function (s) { if (s.getBoundingClientRect().top <= line) n = +s.dataset.scene; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) n = 5;
    var d = dawn.getBoundingClientRect();
    var up = (line - d.top) / d.height;
    var sunrise = up > 0 && up < 1;
    current = sunrise ? 4 : n;
    // The bar takes its colour from whatever is directly behind it, not from the scene in focus.
    var bar = 1;
    scenes.forEach(function (s) { if (s.getBoundingClientRect().top <= 73) bar = +s.dataset.scene; });
    if (bar === 3 && d.top <= 40) bar = (40 - d.top) / d.height > 0.66 ? 4 : 3;
    body.dataset.scene = bar;
    body.dataset.tone = bar > 3 ? 'day' : 'night';
    body.classList.toggle('over', current === 5);
    if (sunrise) setClock(Math.round(960 + up * (now[4] - 960)));
    else if (current === 3) paint();
    else setClock(now[current]);
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(look); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);

  function buzz(phone) {
    if (still.matches) return;
    phone.classList.remove('buzz'); void phone.offsetWidth; phone.classList.add('buzz');
    if (navigator.vibrate) { try { navigator.vibrate([60, 40, 60]); } catch (e) { /* not allowed, no matter */ } }
  }

  /* ---------- 1. three emails ---------- */
  var view = 'inbox';
  function mail(key) { return $('.view[data-view="' + key + '"]'); }
  function show(name) {
    if (view !== 'inbox') finish(view);
    view = name;
    $$('.view').forEach(function (v) { on(v, v.dataset.view === name); });
    hold();
  }
  // Next stays out of the way while a reply on the phone is waiting for a press.
  function hold() {
    $('#inbox').classList.toggle('hold', view !== 'inbox' && S[view] !== 'auto' && S[view] !== 'sent');
    $('#ask').classList.toggle('hold', S.submit === 'ready' || S.submit === 'asked');
  }
  function outcome(key, name) { $$('[data-out]', mail(key)).forEach(function (o) { on(o, o.dataset.out === name); }); }
  function marks() {
    var words = {
      a: { auto: ['ok', 'Answered'], sent: ['ok', 'Sent'], draft: ['need', 'Waiting for you to send'] },
      b: { asked: ['need', 'Needs your answer'], sent: ['ok', 'Sent'] },
      c: { asked: ['need', 'Your reply is ready'], sent: ['ok', 'Sent'] }
    };
    var unread = 0;
    ['b', 'a', 'c'].forEach(function (k) {
      var row = $('[data-open="' + k + '"]'), w = S[k] && words[k][S[k]];
      if (!S[k]) { unread++; return; }
      row.classList.add('read');
      if (w) { row.dataset.mark = w[0]; $('.mark', row).textContent = w[1]; }
    });
    $('#unread').textContent = unread ? unread + ' unread' : 'All read';
  }
  // Each written line is one step; the first arrives almost at once.
  function lines(key, gap) {
    return $$('.step', mail(key)).map(function (p, i) {
      return [i ? gap : 90, function (now) { p.classList.toggle('still', now); on(p); }];
    });
  }
  function settleA() {
    did('a', S.auto ? 'auto' : 'draft');
    outcome('a', S.a); marks();
    bring($('[data-out="' + S.a + '"]', mail('a')), true);
    say(S.a === 'auto' ? 'Answered at ' + stamp.a + '. You were asleep.' : 'A draft is waiting for you to send.');
    ready(1);
  }
  function open(key) {
    var first = !S[key];
    show(key);
    focus(mail(key));
    if (!first) return;
    S[key] = 'open';
    if (key === 'a') {
      play('a', lines('a', 330).concat([[380, function () { pass(1, 5); settleA(); }]]));
    } else {
      play(key, [[420, function () {
        pass(1, 1);
        on($('[data-text="' + key + '"]'));
        buzz($('#phone1'));
        did(key, 'asked'); marks();
        say($('[data-text="' + key + '"] p:nth-child(2)').textContent);
        if (key === 'c') outcome('c', 'asked');
        bring($('[data-text="' + key + '"]'));
      }]]);
    }
  }
  function send(key) {
    if (key === 'a' && S.a !== 'draft' || key !== 'a' && S[key] !== 'asked') return;
    var held = document.activeElement;
    function sent() {
      pass(1, 1);
      did(key, 'sent'); marks();
      outcome(key, 'sent');
      bring($('[data-out="sent"]', mail(key)), true);
      if (!held || held === body || !held.isConnected || getComputedStyle(held).visibility === 'hidden' || mail(key).contains(held)) focus($('[data-out="sent"]', mail(key)));
      say($('[data-out="sent"]', mail(key)).textContent);
      ready(1);
    }
    if (key === 'b') {
      S.b = 'writing';
      on($('[data-text="b"]'), false);
      play('b', lines('b', 330).concat([[380, sent]]));
    } else {
      sent();
    }
  }
  $$('[data-open]').forEach(function (r) { r.addEventListener('click', function () { open(r.dataset.open); }); });
  $$('[data-send]').forEach(function (r) { r.addEventListener('click', function () { send(r.dataset.send); }); });
  $$('[data-back]').forEach(function (r) {
    r.addEventListener('click', function () { var was = view; show('inbox'); focus($('[data-open="' + was + '"]')); });
  });
  $('#auto').addEventListener('click', function () {
    S.auto = !S.auto;
    this.setAttribute('aria-checked', S.auto);
    $('#autoword').textContent = S.auto ? 'on' : 'off';
    if (S.a === 'auto' || S.a === 'draft') settleA();
  });

  /* ---------- 2. the offer ---------- */
  var paper = $('#paper'), deal2 = $('#deal2'), line2 = $('#line2');
  var STOPS = ['accepted', 'deposit', 'conditions', 'closing'];
  var AT = { accepted: 0, deposit: 0.25, conditions: 0.5, firm: 0.75, closing: 1 };
  function stop(line, name) { return $('[data-stop="' + name + '"]', line); }
  function landed(name) {
    line2.style.setProperty('--p', AT[name]);
    on(stop(line2, name));
    if (name === 'closing') on(stop(line2, 'firm'));
  }
  // Lift the highlighted words off the paper and set them down on their stop. Both ends are
  // read again every frame, so it still lands if the page is moving.
  function fly(from, to, className, text, done) {
    var chip = document.createElement('span');
    chip.className = 'chip ' + className;
    chip.textContent = text;
    chip.setAttribute('aria-hidden', 'true');
    body.appendChild(chip);
    var w = chip.offsetWidth, h = chip.offsetHeight, began = 0, over = false;
    function end() { if (over) return; over = true; chip.remove(); done(); }
    function frame(at) {
      if (over) return;
      began = began || at;
      var k = Math.min(1, (at - began) / 560), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(2 - 2 * k, 2) / 2;
      var a = from.getClientRects()[0], b = to.getBoundingClientRect();
      if (!a) return end();
      var x = a.left + (b.left + b.width / 2 - w / 2 - a.left) * e;
      var y = a.top + (b.top + b.height / 2 - h / 2 - a.top) * e - Math.sin(k * Math.PI) * 34;
      var size = 1 + Math.sin(Math.min(k * 2.4, 1) * Math.PI) * 0.1 - e * (window.innerWidth < 700 ? 0.36 : 0.12);
      var edge = w * (1 - size) / 2;
      x = Math.max(6 - edge, Math.min(x, window.innerWidth - w + edge - 6));
      chip.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + size + ')';
      if (k < 1) requestAnimationFrame(frame); else end();
    }
    requestAnimationFrame(frame);
    setTimeout(end, 900);
  }
  function forward() {
    if (S.offer) { finish('offer'); return; }
    S.offer = 'reading';
    paper.style.transform = '';
    paper.classList.remove('held');
    paper.classList.add('flat');
    deal2.classList.remove('over');
    deal2.classList.add('open');
    var had = document.activeElement === $('#forward');
    $('.land').classList.add('finished');
    // Phone screens are short: make sure the paper being read is actually in view.
    var top = paper.getBoundingClientRect().top;
    if (top < 60 || top > 76 && window.innerWidth < 1000) window.scrollBy({ top: top - 72, behavior: still.matches ? 'auto' : 'smooth' });
    var steps = [];
    STOPS.forEach(function (w, i) {
      steps.push([i ? 130 : 160, function () { $('mark[data-w="' + w + '"]').classList.add('lit'); }]);
    });
    STOPS.forEach(function (w, i) {
      steps.push([i ? 170 : 230, function (quick) {
        var from = $('mark[data-w="' + w + '"]');
        if (quick) landed(w); else fly(from, $('.mono', stop(line2, w)), '', from.textContent, function () { landed(w); });
      }]);
    });
    steps.push([600, function () {
      STOPS.forEach(landed);
      deal2.classList.add('read');
      pass(2, 1);
      did('offer', 'open');
      ready(2);
      if (had) focus($('[data-go="2"]'));
      say('Deal opened for 45 Maple. Accepted March 2. Deposit March 3. Financing condition March 9. Closing April 30.');
    }]);
    play('offer', steps);
  }
  $('#forward').addEventListener('click', forward);

  (function drag() {
    var from = null, dx = 0, dy = 0;
    function over() {
      var p = paper.getBoundingClientRect(), d = deal2.getBoundingClientRect();
      return Math.hypot(dx, dy) > 100 || p.bottom - 60 > d.top + 40 && dy > 60;
    }
    paper.addEventListener('pointerdown', function (e) {
      if (S.offer || e.button) return;
      from = { x: e.clientX, y: e.clientY, id: e.pointerId };
      dx = dy = 0;
    });
    window.addEventListener('pointermove', function (e) {
      if (!from || e.pointerId !== from.id) return;
      dx = e.clientX - from.x; dy = e.clientY - from.y;
      if (Math.hypot(dx, dy) < 6) return;
      paper.classList.add('held');
      paper.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (dx / 40 - 1.6) + 'deg)';
      deal2.classList.toggle('over', over());
    });
    function drop(e) {
      if (!from || e.pointerId !== from.id) return;
      var go = e.type === 'pointerup' && over();
      from = null;
      paper.classList.remove('held');
      paper.style.transform = '';
      deal2.classList.remove('over');
      if (go) forward();
    }
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    paper.addEventListener('dragstart', function (e) { e.preventDefault(); });
  })();

  /* ---------- 3. the catch ---------- */
  var line3 = $('#line3'), cal = $('#cal'), page = $('#page');
  function card(name) { return $('[data-c="' + name + '"]'); }
  function days() {
    var d = S.day, clear = S.chase === 'done';
    $('#num').textContent = d;
    $('#wday').textContent = dayName(d);
    $('#lock').textContent = shortDay(d);
    $('[data-clock="3"]').textContent = shortDay(d);
    if (current === 3) paint();
    var need = d >= 8 && !clear, paid = d >= 3;
    stop(line3, 'deposit').className = paid ? 'ok' : '';
    stop(line3, 'conditions').className = clear ? 'ok' : need ? 'need' : '';
    stop(line3, 'firm').className = clear ? 'ok' : '';
    $('span', stop(line3, 'conditions')).textContent = clear ? 'Waived' : 'Mar 9';
    $('span', stop(line3, 'firm')).textContent = clear ? 'Mar ' + S.firm : '';
    line3.style.setProperty('--p', clear ? 0.75 : paid ? 0.25 + Math.min(d - 3, 6) / 6 * 0.25 : 0);
    line3.classList.remove('full');
    var st = $('#st3');
    st.className = 'st ' + (need ? 'need' : 'ok');
    st.textContent = need ? 'Needs you' : 'On track';
    $('#note3').textContent = clear ? 'The financing waiver is in. 45 Maple is firm.'
      : d >= 9 ? 'Financing is due today. Nothing on file yet.'
      : d === 8 ? 'Financing is due tomorrow. Nothing on file yet.'
      : d === 3 ? 'The deposit receipt is in, and filed in your Google Drive.'
      : d === 2 ? 'Accepted today. The deposit is due tomorrow.'
      : 'Nothing due today. Financing is due March\u00a09.';
    cal.setAttribute('aria-disabled', d >= 9 || clear);
    $('#tearhint').textContent = clear ? 'Caught in time.' : d >= 8 ? 'Your phone just buzzed.' : 'Tap to tear one off';
  }
  // Scroll just enough to show el. Measured from layout, since el may still be dropping in.
  function bring(el, clear) {
    var top = -window.scrollY, low = window.innerHeight - 20 - (clear && window.innerWidth < 700 ? 74 : 0);
    for (var n = el; n; n = n.offsetParent) top += n.offsetTop;
    var under = top + el.offsetHeight - low;
    if (under > 0) window.scrollBy({ top: Math.min(under, Math.max(0, top - 70)), behavior: still.matches ? 'auto' : 'smooth' });
  }
  function warn() {
    var text = card('buzz');
    $('p:nth-child(2)', text).textContent = '45 Maple: financing condition due ' + (S.day === 8 ? 'tomorrow' : 'today') + '. Nothing on file yet.';
    $('#phone3').classList.add('awake');
    on(text);
    buzz($('#phone3'));
    if (!S.chase) did('chase', 'buzz', 'Mar ' + S.day);
    bring(text);
  }
  function tear() {
    if (S.chase === 'done' || S.day >= 9) { if (S.chase === 'buzz') { buzz($('#phone3')); bring(card('buzz')); } return; }
    if (!still.matches) {
      var gone = page.cloneNode(true);
      gone.removeAttribute('id');
      $$('[id]', gone).forEach(function (n) { n.removeAttribute('id'); });
      gone.setAttribute('aria-hidden', 'true');
      cal.appendChild(gone);
      var side = S.day % 2 ? 1 : -1;
      gone.animate([
        { transform: 'none' },
        { transform: 'translate(' + side * 14 + 'px,-14px) rotate(' + side * 7 + 'deg)', offset: 0.25 },
        { transform: 'translate(' + side * 90 + 'px,240px) rotate(' + side * 48 + 'deg)', opacity: 0 }
      ], { duration: 460, easing: 'ease-in' });
      setTimeout(function () { gone.remove(); }, 450);
      $('.flick').animate([{ opacity: 0 }, { opacity: 0.3 }, { opacity: 0 }], { duration: 420 });
    }
    S.day++;
    days();
    say(dayName(S.day) + ' March ' + S.day + '. ' + $('#note3').textContent);
    if (S.day >= 8 && (!S.chase || S.chase === 'buzz')) warn();
    due();
  }
  cal.addEventListener('click', tear);
  $('#chase').addEventListener('click', function () {
    if (S.chase !== 'buzz') return;
    did('chase', 'draft', 'Mar ' + S.day);
    $('.draft p:nth-child(3)').textContent = "Hi Marcus, our file for 45 Maple doesn't show the financing waiver yet, and it's due " + (S.day === 8 ? 'tomorrow' : 'today') + '. Could you send it over when you have a moment?';
    $('#phone3').classList.add('busy');
    on(card('buzz'), false);
    on(card('draft'));
    focus(card('draft'));
    say('An email to Marcus Bell is ready. Nothing sends until you approve.');
    bring($('#approvebox'));
  });
  $('#approve').addEventListener('click', function () {
    if (S.chase !== 'draft') return;
    S.chase = 'sent';
    on(card('draft'), false);
    on(card('sent'));
    focus(card('sent'));
    function filled() {
      if (S.chase === 'done') return;
      S.firm = S.day;
      did('chase', 'done', 'Mar ' + S.day);
      days(); due(); brief();
      ready(3);
      say('Marcus Bell sent the financing waiver. 45 Maple is firm.');
    }
    play('chase', [
      [750, function () { on(card('done')); buzz($('#phone3')); bring($('#phone3')); }],
      [420, function (quick) {
        var r = line3.getBoundingClientRect();
        if (quick || r.bottom < 0) filled(); else fly($('#waiver'), $('i', stop(line3, 'conditions')), 'doc', 'Financing waiver', filled);
      }],
      [800, filled]
    ]);
  });

  /* ---------- 4. ask it ---------- */
  function due() {
    var firm = S.chase === 'done';
    $$('[data-due]').forEach(function (p) { p.style.display = (p.dataset.due === 'firm') === firm ? '' : 'none'; });
    if (S.submit === 'sent') return; // what already went out does not change afterwards
    $('[data-waiver]').style.display = firm ? '' : 'none';
    $('[data-missing]').style.display = firm ? 'none' : '';
  }
  function ask(key) {
    if (S[key]) return;
    Object.keys(runs).forEach(function (r) { if (/^(due|note|submit)$/.test(r)) finish(r); });
    var turn = $('[data-turn="' + key + '"]'), btn = $('[data-ask="' + key + '"]');
    $('#thread').appendChild(turn);
    on(turn);
    btn.disabled = true;
    var left = $('[data-ask]:not(:disabled)');
    S[key] = 'asked';
    hold();
    pass(4, 1);
    play(key, [[380, function () {
      turn.classList.add('said');
      did(key, key === 'submit' ? 'ready' : 'done');
      ready(4);
      if (key === 'submit') { bring($('#okbox')); focus($('#oksubmit')); }
      else { focus(left || $('[data-go="4"]')); bring(turn); }
    }]]);
  }
  $$('[data-ask]').forEach(function (b) { b.addEventListener('click', function () { ask(b.dataset.ask); }); });
  $('#submitted').style.display = 'none';
  $('#oksubmit').addEventListener('click', function () {
    if (S.submit !== 'ready') return;
    pass(4, 1);
    did('submit', 'sent');
    $('#okbox').style.display = 'none';
    $('#submitted').style.display = '';
    focus($('#submitted'));
  });

  /* ---------- 5. the brief: only what this visitor did, in their order ---------- */
  function row(key) {
    var v = S[key], firm = S.chase === 'done';
    var t = {
      a: { auto: 'Answered Helen Park about selling in the spring.', sent: 'You sent Helen Park a reply about selling in the spring.', draft: ['A reply to Helen Park is waiting for you to send.', '#inbox'] },
      b: { asked: ['Devon Reid is waiting on your answer about 45 Maple.', '#inbox'], sent: 'Told Devon Reid that 45 Maple takes offers Tuesday.' },
      c: { asked: ['Sarah Okafor wants to make an offer on 12 Oak. Your reply is ready.', '#inbox'], sent: 'You replied to Sarah Okafor, who wants to offer on 12 Oak.' },
      offer: { open: 'Opened 45 Maple from the offer you forwarded. Closing Apr 30.' },
      chase: { buzz: ['Financing on 45 Maple is due Mar 9. Nothing on file yet.', '#days'], draft: ['Your email chasing the financing waiver needs your approval.', '#days'], done: "Chased the financing waiver. It's in, and 45 Maple is firm." },
      due: { done: firm ? "Checked what's due this week: 8 Birch, inspection, Mar 11." : "Checked what's due this week: 45 Maple on Mar 9, 8 Birch on Mar 11." },
      note: { done: 'Saved your note: Sarah prefers mornings.' },
      submit: { ready: ['The 45 Maple package needs your approval.', '#ask'], sent: 'Submitted 45 Maple to your deals team.' }
    }[key][v];
    return t && { time: stamp[key], text: t.push ? t[0] : t, fix: t.push && t[1] };
  }
  var ASLEEP = [
    { time: '11:49 PM', text: 'Hot lead: Sarah Okafor wants to make an offer on 12 Oak. Your reply is ready.', fix: '#inbox' },
    { time: '11:50 PM', text: 'Answered Helen Park about selling in the spring.' },
    { time: '11:51 PM', text: 'Devon Reid asked if 45 Maple is available. We need your answer.', fix: '#inbox' },
    { time: '6:30 AM', text: 'Followed up with Omar Haddad, day 7, no answer yet.' }
  ];
  function brief() {
    var rows = order.map(row).filter(Boolean), slept = !rows.length;
    if (slept) rows = ASLEEP;
    var list = $('#brief'), need = 0;
    list.textContent = '';
    rows.forEach(function (r) {
      var li = document.createElement('li'), t = document.createElement('time'), p = document.createElement('p');
      t.textContent = r.time;
      if (r.fix) {
        need++;
        var b = document.createElement('span'); b.className = 'need'; b.textContent = 'Needs you.';
        p.appendChild(b); p.appendChild(document.createTextNode(' ' + r.text));
      } else p.textContent = r.text;
      li.appendChild(t); li.appendChild(p); list.appendChild(li);
    });
    $('#lead').textContent = (slept ? 'You skipped ahead, so this is how it would have gone. ' : '') +
      (need ? need + (need === 1 ? ' thing needs' : ' things need') + ' you today.' : 'Nothing needs you today.');
  }

  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var to = $(a.getAttribute('href'));
      if (!to) return;
      e.preventDefault();
      Object.keys(runs).forEach(finish);
      to.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
      var head = $('h1, h2', to);
      head.tabIndex = -1; focus(head);
    });
  });

  days(); due(); brief(); look();
})();
