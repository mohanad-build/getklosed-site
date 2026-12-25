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
  var played = false; // true once anything is done in the first four scenes
  var after = {};     // done from the dashboard, so not while they slept
  function did(key, value, time) {
    if (order.indexOf(key) < 0) order.push(key);
    played = true;
    S[key] = value;
    stamp[key] = time || format(now[scene(key)]);
    hold();
    brief();
  }
  function scene(key) { return { a: 1, b: 1, c: 1, offer: 2, due: 4, note: 4, submit: 4 }[key]; }

  function say(text) { $('#live').textContent = ''; setTimeout(function () { $('#live').textContent = text; }, 30); }
  function on(el, yes) { el.classList.toggle('on', yes !== false); }
  function pinned() { return parseInt(getComputedStyle(document.documentElement).getPropertyValue('--bar'), 10); }
  function focus(el) { if (el) el.focus({ preventScroll: true }); }
  // Next has no fixed place on the screen, so bring it into view, but never lose what was just read.
  function ready(n, keep) {
    var go = $('[data-go="' + n + '"]');
    go.classList.add('ready');
    bring(go, keep);
  }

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

  /* ---------- one Sign in on the screen at a time: the one nearest what is being read ---------- */
  var signins = [$('.end .signin'), $('.foot .signin'), $('.top .signin'), $('.clockbar .signin')];
  function oneSignin() {
    var bar = pinned(), used = false;
    signins.forEach(function (a, i) {
      var r = a.getBoundingClientRect(), top = r.top + 12, low = r.bottom - 12, from = i < 2 ? bar : 0; // the words, not the space around them
      var whole = r.width && top >= from && low <= window.innerHeight, part = r.width && low > from && top < window.innerHeight;
      a.classList.toggle('off', !!part && !!(used || !whole)); // one that is off the screen can still be reached by keyboard
      used = used || whole;
    });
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
    walk(current);
    body.classList.toggle('ending', $('.end').getBoundingClientRect().top < window.innerHeight * 0.75);
    oneSignin();
    body.classList.toggle('scrolled', $('.top').getBoundingClientRect().bottom < 8);
    if (sunrise) setClock(Math.round(960 + up * (now[4] - 960)));
    else if (current === 3) paint();
    else setClock(now[current]);
  }
  // One mark for each scene. It stays on the last one through the ending.
  var way = $('#way'), at = 0;
  function walk(n) {
    if (n === at) return;
    at = n;
    way.setAttribute('aria-label', 'Scene ' + n + ' of ' + scenes.length);
    way.style.setProperty('--p', (n - 1) / (scenes.length - 1));
    $$('i', way).forEach(function (m, i) { m.className = i + 1 < n ? 'been' : i + 1 === n ? 'here' : ''; });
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
  // Next steps back while a reply on the phone is waiting for a press.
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
    say(S.a === 'auto' ? 'Answered at ' + stamp.a + '. You were asleep.' : 'A draft is waiting for you to send.');
    ready(1, S.a === 'auto' ? mail('a') : $('.reply', mail('a')));
  }
  function open(key) {
    var first = !S[key];
    var cue = $('#cue');
    if (cue) cue.remove();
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
      if (!held || held === body || !held.isConnected || getComputedStyle(held).visibility === 'hidden' || mail(key).contains(held)) focus($('[data-out="sent"]', mail(key)));
      say($('[data-out="sent"]', mail(key)).textContent);
      ready(1, mail(key));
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
    r.addEventListener('click', function () { var was = view; show('inbox'); focus($('[data-open="' + was + '"]')); bring($('#phone1'), $('#phone1')); });
  });
  $('#auto').addEventListener('click', function () {
    autoSwitch(!S.auto);
    ASLEEP.a = S.auto ? 'auto' : 'draft';
    if (S.a === 'auto' || S.a === 'draft') settleA(); else brief();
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
  // Folded, the paper shows its top third. The rest of its height is given back to the page.
  var offer = $('#offer'), spot = $('#spot'), attach = $('#attach');
  function fold() { offer.style.setProperty('--rest', Math.round(paper.offsetHeight * 2 / 3) + 'px'); }
  // Two folds open one after the other: copies of the paper's thirds, swapped for the real one at the end.
  function unfold() {
    if (still.matches) return;
    var third = paper.offsetHeight / 3, back = 0;
    function part(i) {
      var f = document.createElement('div'), copy = paper.cloneNode(true);
      f.className = 'fold'; f.style.height = third + 'px';
      copy.removeAttribute('id'); $$('[id]', copy).forEach(function (n) { n.removeAttribute('id'); });
      copy.style.marginTop = -third * i + 'px';
      copy.style.clipPath = 'inset(' + (i ? third * i + 'px' : '-30px') + ' 0 ' + third * (2 - i) + 'px)';
      f.appendChild(copy);
      if (i) { f.style.top = third + 'px'; f.appendChild(document.createElement('i')); }
      return f;
    }
    var top = part(0), mid = part(1), low = part(2), all = document.createElement('div');
    all.className = 'folds'; all.setAttribute('aria-hidden', 'true');
    mid.appendChild(low); top.appendChild(mid); all.appendChild(top); spot.appendChild(all);
    paper.style.opacity = 0;
    mid.animate([{ transform: 'rotateX(-176deg)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out', fill: 'both' });
    low.animate([{ transform: 'rotateX(176deg)' }, { transform: 'none' }], { duration: 340, delay: 210, easing: 'ease-in-out', fill: 'both' });
    setTimeout(function () { paper.style.opacity = ''; all.remove(); }, 570);
    back = parseFloat(getComputedStyle(offer).getPropertyValue('--rest'));
    if (window.innerWidth < 1000) $$('.land, .go', offer).forEach(function (el) {
      el.animate([{ transform: 'translateY(' + -back + 'px)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3, .7, .3, 1)' });
    });
  }
  function openOffer() {
    if (S.offer) return;
    S.offer = 'reading';
    offer.classList.add('opened');
    paper.removeAttribute('aria-hidden');
    focus(paper);
    unfold();
    // Phone screens are short: the words have to be seen leaving the paper and landing on the line.
    bring(deal2, $('.p-head'));
    var steps = [];
    STOPS.forEach(function (w, i) {
      steps.push([i ? 130 : 640, function () { $('mark[data-w="' + w + '"]', paper).classList.add('lit'); }]);
    });
    STOPS.forEach(function (w, i) {
      steps.push([i ? 170 : 230, function (quick) {
        var from = $('mark[data-w="' + w + '"]', paper);
        if (quick) landed(w); else fly(from, $('.mono', stop(line2, w)), '', from.textContent, function () { landed(w); });
      }]);
    });
    steps.push([600, function () {
      STOPS.forEach(landed);
      deal2.classList.add('read');
      pass(2, 1);
      did('offer', 'open');
      ready(2, deal2);
      say('Deal opened for 45 Maple. Accepted March 2. Deposit March 3. Financing condition March 9. Closing April 30. ' + $('#itself p').textContent);
    }]);
    play('offer', steps);
  }
  attach.addEventListener('click', openOffer);
  paper.setAttribute('aria-hidden', 'true');
  fold();
  window.addEventListener('resize', fold);
  if (document.fonts) document.fonts.ready.then(fold);
  // The email drops in when the scene comes into view.
  if (window.IntersectionObserver) {
    var post = new IntersectionObserver(function (seen) {
      if (seen.some(function (e) { return e.isIntersecting; })) { offer.classList.add('arrived'); post.disconnect(); }
    }, { rootMargin: '0px 0px -22% 0px' });
    post.observe(offer.querySelector('.desk'));
  } else offer.classList.add('arrived');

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
  // Scroll just enough to show el, but not past the top of keep. Measured from layout, since el
  // may still be dropping in.
  function bring(el, keep, most) {
    function top(n) { for (var y = -window.scrollY; n; n = n.offsetParent) y += n.offsetTop; return y; }
    var under = top(el) + el.offsetHeight - window.innerHeight + 20;
    if (under > 0) window.scrollBy({ top: Math.min(under, Math.max(0, top(keep || el) - pinned() - 12), most || 1e4), behavior: still.matches ? 'auto' : 'smooth' });
  }
  function warn() {
    var text = card('buzz');
    $('p:nth-child(2)', text).textContent = '45 Maple: financing condition due ' + (S.day === 8 ? 'tomorrow' : 'today') + '. Nothing on file yet.';
    settle();
    on(text);
    buzz($('#phone3'));
    if (!S.chase) did('chase', 'buzz', shortDay(S.day));
    bring(text);
  }
  // Every Sunday the week's content turns up. Tearing waits a moment, so nobody taps straight past it.
  var week = $('#week'), waitUntil = 0;
  function sunday() {
    waitUntil = performance.now() + 1000;
    on(week);
    bring(week, cal, cal.offsetHeight / 3); // the calendar has to stay under the finger
  }
  // On Monday the phone needs the room: the sheet gets smaller where it lies.
  function settle() {
    var from = week.getBoundingClientRect(), days = $('#days');
    if (days.classList.contains('awake')) return;
    days.classList.add('awake');
    var to = week.getBoundingClientRect();
    if (still.matches || !to.width) return;
    week.animate([{ transformOrigin: '0 0', transform: 'scale(' + from.width / to.width + ',' + from.height / to.height + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3, .8, .3, 1)' });
  }
  function tear() {
    if (performance.now() < waitUntil) return;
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
    if (S.day === 7) sunday();
    say(dayName(S.day) + ' March ' + S.day + '. ' + (S.day === 7 ? "This week's content is ready: 2 reel scripts and a blog post. " : '') + $('#note3').textContent);
    if (S.day >= 8 && (!S.chase || S.chase === 'buzz')) warn();
    due();
  }
  cal.addEventListener('click', tear);
  $('#chase').addEventListener('click', function () {
    if (S.chase !== 'buzz') return;
    did('chase', 'draft', shortDay(S.day));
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
      did('chase', 'done', shortDay(S.day));
      days(); due(); brief();
      ready(3, $('#deal3'));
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
      if (key === 'submit') { bring($('#okbox')); focus($('#oksubmit')); }
      else focus(left || $('[data-go="4"]'));
      ready(4, turn);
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
    ready(4, $('[data-turn="submit"]'));
  });

  /* ---------- 5. the dashboard: only what this visitor did ---------- */
  // The night as it goes when nobody is awake to press anything.
  var ASLEEP = { a: 'auto', b: 'asked', c: 'asked' };
  var ASLEEP_ROWS = [
    { time: '11:50 PM', text: 'Answered Helen Park about selling in the spring.' },
    { time: '12:21 AM', text: 'Opened 45 Maple from the signed offer in your inbox. Closing Apr 30.' },
    { time: 'Sun Mar 7', text: "Wrote 2 reel scripts and a blog post for the week. They're in your email." },
    { time: '6:30 AM', text: 'Followed up with Omar Haddad, day 7, no answer yet.' }
  ];
  var extra = {}; // the dashboard's own requests that are finished
  function night() {
    var n = {};
    Object.keys(S).forEach(function (k) { n[k] = S[k]; });
    // An email nobody opened was still handled: that is the point of the thing.
    ['a', 'b', 'c'].forEach(function (k) { if (!n[k] || n[k] === 'open') n[k] = ASLEEP[k]; });
    n.skipped = !played;
    return n;
  }
  function warned(n) { return !!n.chase && n.chase !== 'done'; }
  function missing(n) { return n.chase !== 'done'; }
  function when(n) { return n.day === 8 ? 'tomorrow' : 'today'; }

  function row(key) {
    return {
      a: { auto: 'Answered Helen Park about selling in the spring.', sent: 'You sent Helen Park a reply about selling in the spring.' },
      b: { sent: 'Told Devon Reid that 20 Pine takes offers Tuesday.' },
      c: { sent: 'You replied to Sarah Okafor, who wants to offer on 12 Oak.' },
      offer: { open: 'Opened 45 Maple from the signed offer in your inbox. Closing Apr 30.' },
      chase: { done: "Chased the financing waiver. It's in, and 45 Maple is firm." },
      due: { done: "Checked what's due this week." },
      note: { done: 'Saved your note: Sarah prefers mornings.' },
      submit: { sent: 'Submitted 45 Maple to your deals team.' }
    }[key][S[key]];
  }
  // Late evening, then the small hours, then the days in between, then the morning.
  function clock(time) {
    var t = /(\d+):(\d+) (.)/.exec(time);
    return t ? t[1] % 12 * 60 + +t[2] + (t[3] === 'A' ? 720 : 0) : 780 + +/\d+/.exec(time)[0];
  }
  function slept(n) {
    var rows = order.filter(function (k) { return !after[k] && row(k); }).map(function (k) { return { time: stamp[k], text: row(k) }; });
    if (n.a === 'auto' && S.a !== 'auto') rows.push(ASLEEP_ROWS[0]);
    if (S.offer !== 'open') rows.push(ASLEEP_ROWS[1]); // it opens itself, whether or not anyone watched
    rows.push(ASLEEP_ROWS[2]);
    if (n.skipped) rows.push(ASLEEP_ROWS[3]);
    return rows.sort(function (x, y) { return clock(x.time) - clock(y.time); });
  }

  // One card for each thing left undone. Its button goes back to where it can be done.
  function needs(n) {
    var c = [];
    if (n.chase === 'buzz') c.push(['Due ' + when(n), 'Financing waiver, 45 Maple Ave', 'Financing condition is due ' + when(n) + '. Nothing on file yet.', 'Chase them', '#days']);
    if (n.chase === 'draft') c.push(['Ready for review', 'Email to Marcus Bell', 'Asks for the 45 Maple financing waiver. Nothing sends until you approve.', 'Review', '#days']);
    if (n.c === 'asked') c.push(['Hot lead', 'Sarah Okafor wants to make an offer on 12 Oak', 'Your reply is ready. Nothing goes to Sarah until you send it.', 'Review', '#inbox', 'c']);
    if (n.b === 'asked') c.push(['Waiting on you', 'Devon Reid asked if 20 Pine is available', 'We need your answer before we can reply.', 'Answer', '#inbox', 'b']);
    if (n.a === 'draft') c.push(['Ready for review', 'Reply to Helen Park', 'Nothing goes to Helen until you send it.', 'Review', '#inbox', 'a']);
    if (n.submit === 'ready') c.push(['Ready for review', 'Submission for 45 Maple Ave', 'Nothing sends until you approve.', 'Review', '#ask']);
    return c;
  }
  function needCard(c) {
    return '<li class="need-card"><p class="tag">' + c[0] + '</p><h4>' + c[1] + '</h4><p>' + c[2] + '</p>' +
      '<a class="pill" href="' + c[4] + '"' + (c[5] ? ' data-mail="' + c[5] + '"' : '') + '>' + c[3] + '<span class="sr">: ' + c[1] + '</span></a></li>';
  }

  function detail(n) {
    if (n.chase === 'done') return ['ok', 'On track.'];
    return warned(n) ? ['need', 'Financing waiver due ' + when(n) + '.'] : ['ok', 'On track \u00b7 financing due Mar 9'];
  }
  function stops(n, dates) {
    var firm = n.chase === 'done';
    var list = [
      ['Accepted', 'in', 'Mar 2'],
      ['Deposit', 'in', 'Mar 3'],
      ['Conditions', firm ? 'in' : warned(n) ? 'need' : 'now', firm ? 'Mar ' + n.firm : 'Mar 9'],
      ['Firm', firm ? 'in' : '', firm ? 'Mar ' + n.firm : 'Not yet'],
      ['Closing', firm ? 'now' : '', 'Apr 30']
    ];
    var words = { in: 'done', need: 'needs you', now: 'in progress', '': 'not yet' };
    return '<ol class="stops' + (dates ? ' dated' : '') + '">' + list.map(function (s) {
      return '<li class="' + s[1] + '"><i></i><b>' + s[0] + '</b><span class="sr">: ' + words[s[1]] + (dates ? ', ' : '') + '</span>' + (dates ? '<span class="mono">' + s[2] + '</span>' : '') + '</li>';
    }).join('') + '</ol>';
  }

  function people(n) {
    var reply = 'Waiting on their reply';
    var list = [
      { name: 'Sarah Okafor', status: 'Hot', text: 'Wants to make an offer on 12 Oak.' + (n.c === 'sent' ? ' You replied.' : ' Your reply is ready.'), time: '11:41 PM', note: n.note === 'done' && 'Prefers mornings' },
      { name: 'Devon Reid', status: n.b === 'sent' ? reply : 'Waiting on you', text: n.b === 'sent' ? 'Knows that 20 Pine takes offers Tuesday.' : 'Asked if 20 Pine is still available.', time: '11:46 PM' },
      { name: 'Helen Park', status: n.a === 'draft' ? 'Warm' : reply, text: 'Thinking of selling in the spring.' + { auto: ' Answered.', sent: ' You replied.', draft: ' Your reply is ready.' }[n.a], time: '11:44 PM', note: extra.helen && 'Wants to sell in the spring' }
    ];
    if (n.skipped) list.push({ name: 'Omar Haddad', status: reply, text: 'Followed up on day 7. No answer yet.', time: '6:30 AM' });
    return list;
  }
  var STATUSES = ['Hot', 'Warm', 'Waiting on you', 'Waiting on their reply'];
  function badge(status) { return '<span class="badge b' + STATUSES.indexOf(status) + '">' + status + '</span>'; }
  function short(name) { return name.replace(/ (.).*/, ' $1.'); }

  var NUMBERS = ['Nothing', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  function today(n) {
    var cards = needs(n), rows = slept(n), leads = people(n), d = detail(n);
    var head = NUMBERS[cards.length] + (cards.length > 1 ? ' things need' : cards.length ? ' thing needs' : ' needs') + ' you today.';
    var html = '<p class="stamp">Updated ' + format(now[5]) + '</p><p class="headline" id="lead">' + head + '</p><div class="cols"><div>';
    if (cards.length) html += '<h3>Needs you</h3><ul class="need-cards" id="needs">' + cards.map(needCard).join('') + '</ul>';
    html += '<div class="head"><h3>Deals</h3>' + '<button type="button" class="more js-only" data-tab="deals">Open deal</button></div>';
    html += '<div class="home-deal"><h4>45 Maple Ave</h4><p class="cap">Seller \u00b7 closes Apr 30</p>' + stops(n) + '<p class="state ' + d[0] + '">' + d[1] + '</p></div>';
    var list = rows.length ? '<div class="wash"><h3>While you slept</h3><ol id="brief">' + rows.map(function (r) {
      return '<li><time>' + r.time + '</time><p>' + r.text + '</p></li>';
    }).join('') + '</ol></div>' : '';
    // On a wide screen it fills whichever side is shorter. On a phone it always comes last.
    html += (cards.length ? '' : list) + '</div><div><div class="head"><h3>Leads</h3><button type="button" class="more js-only" data-tab="leads">All ' + leads.length + '</button></div><ul class="counts" id="counts">';
    STATUSES.forEach(function (s) {
      var who = leads.filter(function (l) { return l.status === s; });
      if (who.length) html += '<li><b>' + s + '</b><span>' + who.map(function (l) { return short(l.name); }).join(', ') + '</span><strong class="mono">' + who.length + '</strong></li>';
    });
    html += '</ul>' + (cards.length ? list : '');
    return html + '</div></div>';
  }

  function check(state, name, note) { return '<li class="' + state + '"><i></i><b>' + name + '</b><span>' + note + '</span></li>'; }
  function deals(n) {
    var open = missing(n), d = detail(n), tag = d[0] === 'need' ? 'Due ' + when(n) : 'On track';
    var html = '<div class="cols"><div><div class="wash hero"><p class="tag ' + d[0] + '">' + tag + '</p><h3>45 Maple Ave</h3><p class="cap">Seller sale \u00b7 closes Apr 30</p>' +
      stops(n, true) + '<p class="state ' + d[0] + '">' + d[1] + '</p>' +
      '<dl><div><dt>Price</dt><dd>$912,000</dd></div><div><dt>Deposit</dt><dd>$45,000 <span>Received</span></dd></div></dl></div>' +
      '<h3>Checklist</h3>' +
      '<h4 class="cap">Needed</h4><ul class="checks">' + (open ? check(warned(n) ? 'need' : 'open', 'Financing waiver', 'Due Mar 9') : '<li class="nil">Nothing needed right now.</li>') + '</ul>' +
      '<h4 class="cap">Done</h4><ul class="checks">' + (open ? '' : check('in', 'Financing waiver', 'On file since Mar ' + n.firm)) + check('in', 'Deposit receipt', 'On file since Mar 3') + '</ul></div><div>';
    html += '<div class="box"><h3>Submit to your deals team</h3>' + (n.submit === 'sent'
      ? '<p class="done" id="deal-sent">Submitted to the deals team.</p>'
      : (open ? '<p class="cap need">1 thing they will ask for</p><p class="ask-for">Financing waiver is not on file</p>' : '') +
        '<button type="button" class="btn wide" data-task="submit">Draft the submission</button><p class="note">You see the email before anything sends.</p>') + '</div>';
    html += '<div class="wash"><h3>Documents</h3><ul class="docs"><li>Accepted offer<span class="mono">Mar 2</span></li><li>Deposit receipt<span class="mono">Mar 3</span></li>' +
      (open ? '' : '<li>Financing waiver<span class="mono">Mar ' + n.firm + '</span></li>') + '</ul><p class="note">Filed in your Google Drive.</p></div>';
    return html + '</div></div>';
  }
  function leadCard(l) {
    return '<li><h3>' + l.name + '</h3>' + badge(l.status) + '<p>' + l.text + '</p>' + (l.note ? '<p class="lead-note"><b>Your note</b> ' + l.note + '</p>' : '') + '<p class="cap">Last ' + l.time + '</p></li>';
  }

  /* what the ask bar can do tonight: the first two that fit are offered */
  var TASKS = {
    submit: { say: 'Submit 45 Maple to your deals team', step: 'Drafting the submission for 45 Maple Ave', fits: function (n) { return n.submit !== 'sent'; } },
    note: { say: 'Note for Sarah: prefers mornings', step: 'Adding a note for Sarah Okafor', fits: function (n) { return n.note !== 'done'; }, reply: 'Noted for Sarah Okafor: "Prefers mornings."' },
    visit: { say: 'Email Helen to set up a visit', step: 'Drafting the email to Helen Park', to: 'Helen Park', subject: 'A time to see your place', text: "Hi Helen, I'd like to come by and see your place before the spring. What day works for you?", fits: function (n) { return n.a === 'auto' || n.a === 'sent'; } },
    thanks: { say: 'Thank Marcus for the waiver', step: 'Drafting the email to Marcus Bell', to: 'Marcus Bell', subject: 'Financing waiver, 45 Maple Ave', text: 'Hi Marcus, the financing waiver is in our file. Thank you for getting it over so quickly.', fits: function (n) { return n.chase === 'done'; } },
    call: { say: 'Email Sarah to set up a call', step: 'Drafting the email to Sarah Okafor', to: 'Sarah Okafor', subject: 'A call about 12 Oak', text: "Hi Sarah, can we talk about 12 Oak this morning? Tell me what time works and I'll call you.", fits: function (n) { return n.c === 'sent'; } },
    helen: { say: 'Note for Helen: wants to sell in the spring', step: 'Adding a note for Helen Park', fits: function () { return true; }, reply: 'Noted for Helen Park: "Wants to sell in the spring."' }
  };
  function chips(n) {
    return Object.keys(TASKS).filter(function (k) { return !extra[k] && TASKS[k].fits(n); }).slice(0, 2).map(function (k) {
      return '<button type="button" data-task="' + k + '">' + TASKS[k].say + '</button>';
    }).join('');
  }

  function brief() {
    var n = night();
    $('#pastanswer').style.display = S.b === 'sent' ? '' : 'none';
    $('#skipped').style.display = n.skipped ? '' : 'none';
    $('#today').innerHTML = today(n);
    $('#deals').innerHTML = deals(n);
    $('#leadlist').innerHTML = people(n).map(leadCard).join('');
    $('#chips').innerHTML = chips(n);
    $('#same').textContent = !n.skipped && (S.b === 'sent' || n.due || n.note && !after.note || n.submit && !after.submit) ? 'The same assistant you just texted.' : 'The same assistant you text.';
  }

  function autoSwitch(yes) {
    S.auto = yes;
    ['', '5'].forEach(function (n) {
      $('#auto' + n).setAttribute('aria-checked', yes);
      $('#autoword' + n).textContent = yes ? 'on' : 'off';
    });
    $('#autohelp').textContent = yes ? 'New leads get a reply without you.' : 'Replies wait for you to send them.';
  }
  // Switched here it is morning, so it only changes what happens next, not what already went out.
  $('#auto5').addEventListener('click', function () { autoSwitch(!S.auto); });

  /* tabs */
  var tabs = $$('#dash [role="tab"]');
  function tab(name, from) {
    tabs.forEach(function (t) {
      var yes = t.id === 'tab-' + name;
      t.setAttribute('aria-selected', yes);
      t.tabIndex = yes ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !yes;
      if (yes && from === 'keys') t.focus();
    });
    if (from === 'link') focus($('#' + name));
    // The tabs stay pinned while a panel scrolls, so a new panel always opens at its top.
    var top = $('#dash').getBoundingClientRect().top - pinned();
    if (top < 0) window.scrollBy({ top: top, behavior: 'instant' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { tab(t.id.slice(4)); });
    t.addEventListener('keydown', function (e) {
      var to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      tab(tabs[(to + tabs.length) % tabs.length].id.slice(4), 'keys');
    });
  });

  /* the sheet that rises from the ask bar */
  var sheet = $('#sheet'), sheetBody = $('#sheet-body');
  function behind(yes) { $$('#dash > .tabs, #dash > .panel, #askbar').forEach(function (el) { el.inert = yes; }); }
  function closeSheet() {
    if (sheet.hidden) return;
    finish('sheet');
    sheet.hidden = true;
    behind(false);
    $('#askbox').classList.remove('full');
    $('#askbox span').textContent = 'Ask your assistant to do something';
    focus($('#chips button') || $('#dash [aria-selected="true"]'));
  }
  function approval(key, n) {
    var t = TASKS[key], sub = key === 'submit';
    var html = '<div class="approval"><p class="cap">Ready to ' + (sub ? 'submit' : 'send') + ' \u00b7 from your Gmail</p>' +
      '<p class="kv"><span>To</span><b>' + (sub ? 'Your deals team' : t.to) + '</b></p><p class="kv"><span>Subject</span><b>' + (sub ? 'Deal submission: 45 Maple Ave' : t.subject) + '</b></p>';
    html += sub
      ? '<p>45 Maple Ave. Seller sale. Closing Apr 30.</p><p><b>Attached:</b> accepted offer, deposit receipt' + (missing(n) ? '.' : ', financing waiver.') + '</p>' + (missing(n) ? '<p class="amber">Still outstanding: financing waiver.</p>' : '')
      : '<p>' + t.text + '</p><p class="note">Plus your sign-off and signature.</p>';
    return html + '</div><button type="button" class="btn wide" data-approve="' + key + '">Approve and ' + (sub ? 'submit' : 'send') + '</button><p class="note">Nothing sends until you approve.</p>';
  }
  // The same request made here or by text in scene 4 is one request: keep both places in step.
  function mirror(key, value) {
    var turn = $('[data-turn="' + key + '"]');
    if (!S[key]) { $('#thread').appendChild(turn); on(turn); turn.classList.add('said'); $('[data-ask="' + key + '"]').disabled = true; after[key] = true; }
    if (value === 'sent') { after[key] = true; $('#okbox').style.display = 'none'; $('#submitted').style.display = ''; }
    var was = played;
    did(key, value, format(now[5]));
    if (!was) { played = false; brief(); }
  }
  function task(key) {
    var t = TASKS[key], html = '<p class="mine-ask">' + t.say + '</p>';
    ['due', 'note', 'submit'].forEach(finish);
    $('#askbox').classList.add('full');
    $('#askbox span').textContent = t.say;
    sheetBody.innerHTML = html + '<p class="step-now">' + t.step + '</p>';
    sheet.hidden = false;
    behind(true);
    focus($('#sheet-title'));
    bring($('.sheet'));
    play('sheet', [[850, function () {
      pass(5, 1);
      if (t.reply) {
        if (key === 'note') mirror('note', 'done');
        extra[key] = true; brief();
        sheetBody.innerHTML = html + '<p class="done">' + t.reply + '</p>';
        say(t.reply);
      } else {
        if (key === 'submit' && S.submit !== 'ready') mirror('submit', 'ready');
        sheetBody.innerHTML = html + approval(key, night());
        focus($('[data-approve]'));
        say('An email is ready. Nothing sends until you approve.');
      }
      bring($('.sheet'));
    }]]);
  }
  function approve(key) {
    var t = TASKS[key];
    if (key === 'submit') { if (S.submit !== 'ready') return; mirror('submit', 'sent'); }
    extra[key] = true;
    brief();
    sheetBody.innerHTML = '<p class="mine-ask">' + t.say + '</p><p class="done" tabindex="-1">' + (key === 'submit' ? 'Submitted to your deals team' : 'Sent to ' + t.to) + ' from your Gmail.</p>';
    focus($('.done', sheetBody));
    say($('.done', sheetBody).textContent);
  }
  $('#dash').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && b.dataset.tab) tab(b.dataset.tab, 'link');
    else if (b && b.dataset.task) task(b.dataset.task);
    else if (b && b.dataset.approve) approve(b.dataset.approve);
    else if (e.target === sheet || b && b.id === 'sheet-close') closeSheet();
  });
  $('#dash').addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  /* ---------- coming soon: each picture moves only while it is on screen ---------- */
  if (window.IntersectionObserver) {
    var watch = new IntersectionObserver(function (seen) {
      seen.forEach(function (e) { e.target.classList.toggle('play', e.isIntersecting && !still.matches); });
    }, { threshold: 0.6 });
    $$('.stage').forEach(function (s) { watch.observe(s); });
  }

  // The row of cards: the arrow keys move a card at a time, and it is only a stop when it can scroll.
  var rail = $('#rail');
  function railStop() { if (rail.scrollWidth > rail.clientWidth + 2) rail.tabIndex = 0; else rail.removeAttribute('tabindex'); }
  rail.addEventListener('keydown', function (e) {
    var way = { ArrowRight: 1, ArrowLeft: -1 }[e.key], cards = $$('li', rail);
    if (!way || rail.scrollWidth <= rail.clientWidth + 2) return;
    e.preventDefault();
    rail.scrollBy({ left: way * (cards[1].offsetLeft - cards[0].offsetLeft), behavior: still.matches ? 'auto' : 'smooth' });
  });
  window.addEventListener('resize', railStop);
  railStop();

  // Links between scenes, including the ones the dashboard draws later.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'), to = a && $(a.getAttribute('href'));
    if (!to) return;
    e.preventDefault();
    Object.keys(runs).forEach(finish);
    if (a.dataset.mail && S[a.dataset.mail]) show(a.dataset.mail);
    to.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
    var head = $('h1, h2', to);
    head.tabIndex = -1; focus(head);
  });

  days(); due(); brief(); look();
})();
