/*
 * app.js: Moving Day.
 * Two buildings, one button. The left building grows by one room when it is full.
 * The right one grows by a multiple (you choose x1.5, x2 or x3).
 * Every number and chart point is driven by the animation, so it always matches what you see.
 * The cost model is in sim.js, the 3D renderer in gl.js and stage.js, the chart in charts.js.
 */
(function () {
  'use strict';
  var MD = window.MD;
  function $(id) { return document.getElementById(id); }
  function money(v) { return '$' + Math.round(v).toLocaleString('en-US'); }
  function money2(v) { return '$' + v.toFixed(2); }

  var N = 32;
  var stage = new MD.Stage($('gl'), $('tags'), $('safe'));
  if (!stage.ok) { $('fallback').hidden = false; return; }
  MD.aspect = 2;

  var LEFT = { id: 'plus1', next: MD.STRATS.plus1.next, color: MD.STRATS.plus1.color, tag: '+1', name: 'Grow by 1 room', verb: 'Growing one room at a time' };
  var RIGHTS = {
    x15: { id: 'x15', next: MD.STRATS.x15.next, color: MD.STRATS.x15.color, tag: '×1.5', name: 'Grow by 50%', verb: 'Growing by 50%' },
    double: { id: 'double', next: MD.STRATS.double.next, color: MD.STRATS.double.color, tag: '×2', name: 'Double the rooms', verb: 'Doubling' },
    triple: { id: 'triple', next: MD.STRATS.triple.next, color: MD.STRATS.triple.color, tag: '×3', name: 'Triple the rooms', verb: 'Tripling' }
  };
  var rightId = 'double';
  var plans, sims, lanes, d, avgs, n, autoTimer = 0, doneShown = false, doneTimer = 0, yHint = 4;

  function say(t) { $('caption').textContent = t; }

  function slotWorld(lane, cap, i) {
    var L = MD.layout(cap), row = Math.floor(i / L.W), col = i % L.W;
    return [lane.cx - L.W / 2 + col + 0.37, row + 0.95, 0.4];
  }

  function drawChart() {
    MD.charts.lines($('chart'), plans.map(function (p, i) {
      return { tag: p.tag, color: p.color, avgs: avgs[i], upTo: avgs[i].length };
    }), N, yHint, null, { x: 'Boxes stored so far', y: 'Average cost per box ($)' });
  }

  function render() {
    for (var i = 0; i < 2; i++) {
      $('tot' + i).textContent = money(d[i].total);
      $('avg' + i).textContent = d[i].size ? money2(d[i].total / d[i].size) : '$0.00';
    }
    $('count').textContent = n + ' of ' + N + ' boxes';
    $('sr').textContent = 'Left building paid ' + money(d[0].total) + ' for ' + d[0].size + ' boxes. Right building paid ' + money(d[1].total) + ' for ' + d[1].size + ' boxes.';
  }

  function init() {
    clearInterval(autoTimer); autoTimer = 0; clearTimeout(doneTimer);
    $('auto').textContent = 'Play it for me';
    plans = [LEFT, RIGHTS[rightId]];
    $('name1').textContent = plans[1].name;
    Array.prototype.forEach.call($('plans').children, function (b) { b.setAttribute('aria-pressed', b.dataset.id === rightId); });
    sims = plans.map(function (p) { return MD.createSim(p.next); });
    d = [{ total: 0, size: 0 }, { total: 0, size: 0 }];
    avgs = [[], []];
    n = 0; doneShown = false;
    var tl = plans.map(function (p) { return MD.timeline(p.next, N).events; });
    yHint = Math.max.apply(null, tl.map(function (e) { return Math.max.apply(null, e.map(function (x) { return x.avg; })); }));
    var finalCap = tl.map(function (e) { return e[N - 1].cap; });
    var maxW = Math.max(MD.layout(finalCap[0]).W, MD.layout(finalCap[1]).W);
    var cx = maxW / 2 + 2.2;
    lanes = stage.setLanes(plans.map(function (p, i) {
      return { id: 'l' + i, tag: p.tag, color: p.color, cx: i === 0 ? -cx : cx, style: 'swap', fixedHalf: MD.layout(finalCap[i]).W / 2 + 0.8 };
    }));
    lanes.forEach(function (lane, i) {
      lane.on.copy = function (k) { d[i].total += k; render(); };
      lane.on.land = function (ev) {
        d[i].total += 1; d[i].size = ev.size;
        avgs[i].push(d[i].total / ev.size);
        render(); drawChart();
        if (ev.moved) { var w = slotWorld(lane, ev.cap, ev.size - 1); stage.pop(money(ev.cost), 'big', w[0], w[1], w[2]); }
      };
    });
    stage.tempo = 2.2;
    $('add').disabled = false;
    $('result').classList.remove('final');
    $('resTitle').textContent = 'What to watch';
    $('resText').textContent = 'Keep adding boxes. One line should climb and the other should level off.';
    $('again').hidden = true;
    say('Press the button to store your first box.');
    render(); drawChart();
  }

  function story(k) {
    if (k === 1) say('Placing a box costs $1.');
    else if (k === 2) say('Both buildings are full, so every box moves into a bigger one. Moving costs $1 per box.');
    else if (k === 3) say('The left building only grows by one room, so it is full again right away.');
    else if (k === 7) say('Left moves every box on almost every add. Right only moves now and then.');
    else if (k === 14) say('After 14 boxes: left has paid ' + money(sims[0].total) + ' and right has paid ' + money(sims[1].total) + '.');
    else if (k === 22) say('Watch the lines. Left keeps climbing. Right stays almost flat.');
    else if (k === N) say('All ' + N + ' boxes are in. Let the buildings finish moving.');
  }

  function add() {
    if (n >= N) return;
    n++;
    lanes.forEach(function (lane, i) { lane.enqueue(sims[i].append()); });
    story(n);
    render();
    if (n >= N) { $('add').disabled = true; clearInterval(autoTimer); autoTimer = 0; $('auto').textContent = 'Play it for me'; }
  }

  function idle(l) { return l.queue.length === 0 && !l.cur; }

  function showResult() {
    var t0 = sims[0].total, t1 = sims[1].total, p = plans[1];
    var ratio = Math.max(1, Math.round(t0 / t1));
    $('result').classList.add('final');
    $('resTitle').textContent = p.verb + ' costs about ' + ratio + ' times less';
    $('resText').innerHTML = LEFT.verb + ' cost <b>' + money(t0) + '</b> to store ' + N + ' boxes, or ' + money2(t0 / N) + ' per box, and the line keeps climbing. ' +
      p.verb + ' cost <b>' + money(t1) + '</b>, or ' + money2(t1 / N) + ' per box, and the line levels off. ' +
      'Each time the building grows by a multiple, the next move is bigger but comes proportionally later, so the cost per box stays about the same however many boxes you store. That is <b>amortized O(1)</b>, and it is how a Python list or a Java ArrayList grows.';
    $('again').hidden = false;
    say('Done. Try a different growth factor on the right, or start over.');
  }

  $('add').addEventListener('click', add);
  $('again').addEventListener('click', init);
  Array.prototype.forEach.call($('plans').children, function (b) {
    b.addEventListener('click', function () { rightId = b.dataset.id; init(); });
  });
  $('auto').addEventListener('click', function () {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = 0; this.textContent = 'Play it for me'; return; }
    if (n >= N) return;
    this.textContent = 'Pause';
    autoTimer = setInterval(add, 800);
  });
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); add(); }
  });
  $('gl').addEventListener('keydown', function (e) {
    var k = e.key, used = true;
    if (k === 'ArrowLeft') stage.nudge(-0.08, 0, 0); else if (k === 'ArrowRight') stage.nudge(0.08, 0, 0);
    else if (k === 'ArrowUp') stage.nudge(0, -0.06, 0); else if (k === 'ArrowDown') stage.nudge(0, 0.06, 0);
    else if (k === '+' || k === '=') stage.nudge(0, 0, -0.1); else if (k === '-') stage.nudge(0, 0, 0.1);
    else used = false;
    if (used) e.preventDefault();
  });
  window.addEventListener('resize', function () { drawChart(); });

  var last = performance.now();
  function loop(now) {
    var dt = Math.min((now - last) / 1000, 0.1); last = now;
    stage.frame(dt);
    if (n >= N && !doneShown && lanes.every(idle)) { doneShown = true; doneTimer = setTimeout(showResult, 700); }
    requestAnimationFrame(loop);
  }

  init();
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(loop); });
  window.__s = { stage: stage, add: add, init: init, get n() { return n; }, get d() { return d; } };
})();
