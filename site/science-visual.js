const escapeText = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const cols = 4;
const nodes = Array.from({ length: 12 }, (_, i) => i);
const coordinate = i => [36 + (i % cols) * 104, 36 + Math.floor(i / cols) * 72];
const adjacent = (a, b) => nodes.includes(a) && nodes.includes(b) &&
  (Math.abs(a - b) === cols || (Math.floor(a / cols) === Math.floor(b / cols) && Math.abs(a - b) === 1));
const nodeName = i => String.fromCharCode(65 + i % cols) + (1 + Math.floor(i / cols));
const labels = { cell: '電池', lamp: '燈泡', resistor: '電阻器', variable: '變阻器', ammeter: '安培計', voltmeter: '伏特計' };
const symbols = {
  cell: '<path d="M-6 -17v34 M6 -9v18"/><text x="-12" y="-12">+</text>',
  lamp: '<circle r="15"/><path d="M-10 -10l20 20m0 -20l-20 20"/>',
  resistor: '<rect x="-17" y="-8" width="34" height="16"/>',
  variable: '<rect x="-17" y="-8" width="34" height="16"/><path d="M-18 17L18 -17m-9 1l9 -1l-1 9"/>',
  ammeter: '<circle r="15"/><text text-anchor="middle" y="5">A</text><text x="-24" y="-9">+</text>',
  voltmeter: '<circle r="15"/><text text-anchor="middle" y="5">V</text><text x="-24" y="-9">+</text>',
};

export const isVisualTask = q => q.type === 'circuit-drawing' || q.type === 'graph-plotting';

// Collapse ideal wires into electrical nodes and compare component terminal memberships.
function circuitIssues(q, answer) {
  const { parts, nets, current } = q.circuit;
  if (!Array.isArray(answer?.edges)) return ['請畫出電路。'];
  const edges = answer.edges;
  const used = new Set();
  const parent = [...nodes];
  const find = i => parent[i] === i ? i : find(parent[i]);
  const placed = new Map();
  for (const { part, a, b } of edges) {
    const segment = [a,b].sort().join(':');
    if (!adjacent(a,b) || used.has(segment)) return ['每段線只可連接兩個相鄰格點，且不可重疊。'];
    used.add(segment);
    if (part === 'wire') parent[find(a)] = find(b);
    else {
      if (!Object.hasOwn(parts, part) || placed.has(part)) return ['每個指定元件只可放置一次。'];
      placed.set(part, [a,b]);
    }
  }
  const dangling = edges.some(({part,a,b}) => part === 'wire' &&
    [a,b].some(node => edges.filter(edge => edge.a === node || edge.b === node).length === 1));
  if (dangling) return ['有導線末端未接上其他元件或導線，請檢查斷路或多餘接線。'];
  const missing = Object.keys(parts).filter(part => !placed.has(part));
  if (missing.length) return ['欠缺元件：' + missing.join('、') + '。'];
  for (const [part, [a,b]] of placed) {
    if (find(a) === find(b)) return [part + ' 的兩端被導線直接接通，形成短路。'];
  }

  const terminal = token => {
    const [part, side] = token.split(':');
    return find(placed.get(part)[Number(side)]);
  };
  const polar = part => ['cell','ammeter','voltmeter'].includes(parts[part]);
  let matches = false;
  // Non-polarized components can be drawn in either orientation.
  const reversible = [...placed.keys()].filter(part => !polar(part));
  for (let mask = 0; mask < 2 ** reversible.length; mask++) {
    const mapped = nets.map(net => net.map(token => {
      const [part, side] = token.split(':');
      const index = reversible.indexOf(part);
      return terminal(index >= 0 && mask & (1 << index) ? part + ':' + (1 - Number(side)) : token);
    }));
    if (mapped.every(net => net.every(node => node === net[0])) && new Set(mapped.map(net => net[0])).size === nets.length) {
      matches = true;
      break;
    }
  }
  const issues = [];
  const connectedNets = new Set([...placed.values()].flat().map(find));
  if (edges.some(({part,a}) => part === 'wire' && !connectedNets.has(find(a)))) {
    issues.push('請移除未接上任何元件的獨立導線迴路。');
  }
  if (!matches) {
    const onSamePair = (part, other) => placed.get(part).map(find).every(n => placed.get(other).map(find).includes(n));
    for (const [part, load] of Object.entries(q.circuit.parallel ?? {})) {
      if (!onSamePair(part, load)) issues.push(part + ' 須並聯在 ' + load + ' 的兩端。');
    }
    for (const [part, load] of Object.entries(q.circuit.series ?? {})) {
      const branches = [...placed.values()].flat().map(find);
      const shared = placed.get(part).map(find).find(n => placed.get(load).map(find).includes(n) && branches.filter(branch => branch === n).length === 2);
      if (shared === undefined) issues.push(part + ' 須與 ' + load + ' 串聯，中間不能有分岔。');
    }
    if (!issues.length) issues.push('請核對電路的接點、分岔和正負端。帶 + 的一端須接向電池正極一側。');
  }
  if (current && matches) {
    const target = nets.find(net => net.includes(current.inlet)).find(token => token !== current.inlet);
    const [part] = current.inlet.split(':');
    const [a,b] = placed.get(part);
    const expected = find(a) === terminal(target) ? 'forward' : 'backward';
    if (answer.direction !== expected) issues.push('外電路的傳統電流由電池正極流向負極。請反查 ' + part + ' 的箭嘴。');
  }
  return issues;
}

function graphIssues(q, answer) {
  const { axes, points, tolerance, line } = q.graph;
  const issues = [];
  if (answer?.x !== axes.x) issues.push('橫軸的物理量或單位不正確。');
  if (answer?.y !== axes.y) issues.push('縱軸的物理量或單位不正確。');
  const actual = Array.isArray(answer?.points) ? [...answer.points].sort((a,b) => a[0] - b[0]) : [];
  if (actual.length !== points.length) issues.push('應標出 ' + points.length + ' 個數據點。');
  else points.forEach(([x,y], i) => {
    if (!Number.isFinite(actual[i][0]) || !Number.isFinite(actual[i][1]) ||
        Math.abs(actual[i][0] - x) > tolerance[0] || Math.abs(actual[i][1] - y) > tolerance[1]) {
      issues.push('請重讀第 ' + (i + 1) + ' 行的長度和電流，再核對該點的位置。');
    }
  });
  if (answer?.line !== line) issues.push(line === 'smooth' ? '請用平滑曲線連接各點。' : '請依指示選擇連線方式。');
  return issues;
}

const check = (q, answer) => q.type === 'circuit-drawing' ? circuitIssues(q, answer) : graphIssues(q, answer);
export const gradeVisual = (q, answer) => check(q, answer).length === 0;

function circuitImage(q, answer, selectedNode) {
  const { parts, current } = q.circuit;
  const edges = answer.edges;
  const artwork = edges.map(({part,a,b}) => {
    const [x1,y1] = coordinate(a);
    const [x2,y2] = coordinate(b);
    if (part === 'wire') return `<path d="M${x1} ${y1}L${x2} ${y2}"/>`;
    const angle = Math.atan2(y2-y1,x2-x1) * 180 / Math.PI;
    const half = Math.hypot(x2-x1,y2-y1) / 2;
    const gap = parts[part] === 'cell' ? 6 : ['resistor','variable'].includes(parts[part]) ? 17 : 15;
    const arrow = current?.inlet.startsWith(part + ':') && answer.direction
      ? answer.direction === 'forward' ? 'M-16 25h32l-5 -5m5 5l-5 5' : 'M16 25h-32l5 -5m-5 5l5 5' : '';
    return `<g transform="translate(${(x1+x2)/2} ${(y1+y2)/2}) rotate(${angle})">
      <path d="M${-half} 0H${-gap} M${gap} 0H${half}"/>${symbols[parts[part]]}
      ${arrow ? `<path class="current-arrow" d="${arrow}"/>` : ''}</g>`;
  }).join('');
  return `<svg class="science-circuit" viewBox="0 0 384 220" aria-hidden="true">${artwork}
    ${nodes.map(i => {
      const [x,y] = coordinate(i);
      const count = edges.filter(edge => edge.a === i || edge.b === i).length;
      return `<circle class="${selectedNode === i ? 'picked' : count > 2 ? 'junction' : 'peg'}" cx="${x}" cy="${y}" r="${count > 2 ? 4 : 3}"/><text x="${x+5}" y="${y-9}">${nodeName(i)}</text>`;
    }).join('')}</svg>`;
}

const box = { left: 44, bottom: 202, width: 310, height: 180 };
const lineOptions = { smooth: '平滑曲線', straight: '折線', none: '只標點' };
const sorted = points => [...points].sort((a,b) => a[0] - b[0]);

function graphImage(q, answer) {
  const { max, step } = q.graph;
  const toX = x => box.left + x / max[0] * box.width;
  const toY = y => box.bottom - y / max[1] * box.height;
  const points = sorted(answer.points).map(([x,y]) => [toX(x),toY(y)]);
  const path = points.map(([x,y], i) => {
    if (!i) return `M${x} ${y}`;
    if (answer.line !== 'smooth') return `L${x} ${y}`;
    const [px,py] = points[i-1];
    // A cubic Hermite segment with a continuous tangent through each measured point.
    const slope = (a,b) => (b[1]-a[1]) / (b[0]-a[0] || 1);
    const tangent = j => {
      if (!j) return slope(points[j],points[j+1]);
      if (j === points.length - 1) return slope(points[j-1],points[j]);
      const before = slope(points[j-1],points[j]);
      const after = slope(points[j],points[j+1]);
      return before * after > 0 ? 2 * before * after / (before + after) : 0;
    };
    const span = (x-px)/3;
    return `C${px+span} ${py+span*tangent(i-1)} ${x-span} ${y-span*tangent(i)} ${x} ${y}`;
  }).join(' ');
  return `<svg class="science-graph" viewBox="0 0 380 250" aria-hidden="true">
    ${Array.from({length: Math.round(max[0]/step[0])+1}, (_,i) => { const x = toX(i*step[0]); return `<path d="M${x} 22V202"/><text text-anchor="middle" x="${x}" y="220">${+(i*step[0]).toFixed(3)}</text>`; }).join('')}
    ${Array.from({length: Math.round(max[1]/step[1])+1}, (_,i) => { const y = toY(i*step[1]); return `<path d="M44 ${y}H354"/><text text-anchor="end" x="39" y="${y+4}">${+(i*step[1]).toFixed(3)}</text>`; }).join('')}
    <path class="axis" d="M44 22V202H354"/>
    <text x="44" y="14">${escapeText(answer.y)}</text>
    <text text-anchor="end" x="354" y="242">${escapeText(answer.x)}</text>
    ${answer.line && answer.line !== 'none' && points.length > 1 ? `<path class="plot-line" d="${path}"/>` : ''}
    ${points.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join('')}</svg>`;
}

const describeEdges = edges => edges.map(({part,a,b}) => `${part === 'wire' ? '導線' : part} ${nodeName(a)} → ${nodeName(b)}`).join('；');
const describePoints = points => sorted(points).map(([x,y]) => `(${x}, ${y})`).join('、');

export function visualReview(q, selected) {
  const circuit = q.type === 'circuit-drawing';
  const model = circuit ? { edges: q.circuit.model, direction: q.circuit.current?.modelDirection } :
    { ...q.graph.axes, points: q.graph.points, line: q.graph.line };
  const draw = circuit ? structure => circuitImage(q, structure) : structure => graphImage(q, structure);
  const describe = circuit ? structure => describeEdges(structure.edges) +
    (structure.direction ? `；電流箭嘴：${structure.direction === 'forward' ? '第一端 → 第二端' : '第二端 → 第一端'}` : '') :
    structure => `${structure.x || '未選擇橫軸'} · ${structure.y || '未選擇縱軸'} · ${lineOptions[structure.line] ?? '未選擇連線'} · ${describePoints(structure.points)}`;
  const figure = (name, structure) => `<figure class="visual-review">${draw(structure)}<figcaption><strong>${name}</strong> · ${escapeText(describe(structure))}</figcaption></figure>`;
  const issues = selected ? check(q, selected) : [];
  return (selected ? figure('你的作答', selected) : '') + figure('圖解參考答案', model) +
    (issues.length ? `<ul class="visual-issues">${issues.map(issue => `<li>${escapeText(issue)}</li>`).join('')}</ul>` : '');
}

export function visualControls(q) {
  const circuit = q.type === 'circuit-drawing';
  const option = value => `<option>${escapeText(value)}</option>`;
  const select = (name, label, values) => `<label>${label}<select name="${name}"><option value="">請選擇</option>${values.map(option).join('')}</select></label>`;
  return `<fieldset id="visual-task"><legend>${circuit ? '繪畫電路' : '繪製圖線'}</legend>
    <p>${circuit ? '選取元件或導線，再按兩個相鄰格點。帶 + 的元件由正端開始。也可用格點選單。' : '選擇帶單位的橫軸和縱軸。點按格線或輸入坐標加點，再選擇連線方式。'}</p>
    ${circuit ? select('part', '元件', ['導線', ...Object.entries(q.circuit.parts).map(([id, kind]) => id + ' · ' + labels[kind])]) :
      select('x', '橫軸', q.graph.axisChoices) + select('y', '縱軸', q.graph.axisChoices)}
    <div class="visual-board"></div>
    <div class="visual-entry">${circuit
      ? select('a','第一端', nodes.map(nodeName)) + select('b','第二端', nodes.map(nodeName)) :
      '<label>橫坐標<input name="px" inputmode="decimal" type="number" step="any"></label><label>縱坐標<input name="py" inputmode="decimal" type="number" step="any"></label>'}
      <button type="button" id="visual-add">${circuit ? '加上連接' : '加點'}</button></div>
    ${circuit ? q.circuit.current ? select('direction',q.circuit.current.inlet.split(':')[0] + ' 的電流方向', ['第一端 → 第二端', '第二端 → 第一端']) : '' :
      select('line','連線', Object.values(lineOptions))}
    <p id="visual-status" role="status"></p>
    <div class="actions"><button type="button" id="visual-undo">撤銷最後一筆</button>
    <button type="button" id="visual-submit" class="primary">提交答案</button></div></fieldset>`;
}

export function bindVisual(root, q, submit, { draft, saveDraft, locked = false } = {}) {
  const editor = root.querySelector('#visual-task');
  const board = editor.querySelector('.visual-board');
  const status = editor.querySelector('#visual-status');
  const field = name => editor.querySelector(`[name="${name}"]`);
  const circuit = q.type === 'circuit-drawing';
  const directionOptions = { forward: '第一端 → 第二端', backward: '第二端 → 第一端' };
  const answer = draft ? structuredClone(draft) : circuit ? { edges: [], direction: '' } : { points: [], x: '', y: '', line: '' };
  let selectedNode;
  const marks = circuit ? answer.edges : answer.points;

  function draw(message = '') {
    board.innerHTML = circuit ? circuitImage(q, answer, selectedNode) : graphImage(q, answer);
    status.textContent = [message, circuit ? describeEdges(marks) : describePoints(marks)].filter(Boolean).join(' ');
    editor.querySelector('#visual-undo').disabled = !marks.length;
    editor.querySelector('#visual-submit').disabled = !marks.length;
  }
  function changed() {
    saveDraft?.(answer);
    draw();
  }
  function addEdge(a,b) {
    const choice = field('part').value;
    const part = choice === '導線' ? 'wire' : choice.split(' · ')[0];
    if (!part || !adjacent(a,b)) return draw('請選取元件及兩個相鄰格點。');
    if (marks.some(edge => (edge.a === a && edge.b === b) || (edge.a === b && edge.b === a))) return draw('這一段已有元件或導線。');
    if (part !== 'wire' && marks.some(edge => edge.part === part)) return draw('此元件已放置。');
    marks.push({ part,a,b });
    changed();
  }
  function addPoint(x,y) {
    const { max } = q.graph;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > max[0] || y > max[1]) return draw('坐標須在圖表範圍內。');
    if (marks.some(([px]) => px === x)) return draw('這個橫坐標已有數據點，請先撤銷。');
    if (marks.length >= 20) return draw('最多可標二十點。');
    marks.push([x, +y.toFixed(5)]);
    changed();
  }

  if (circuit) {
    field('part').value = '導線';
    if (field('direction')) {
      field('direction').value = directionOptions[answer.direction] ?? '';
      field('direction').onchange = event => {
        answer.direction = Object.keys(directionOptions).find(key => directionOptions[key] === event.target.value) ?? '';
        changed();
      };
    }
  } else {
    for (const axis of ['x','y']) {
      field(axis).value = answer[axis];
      field(axis).onchange = event => { answer[axis] = event.target.value; changed(); };
    }
    field('line').value = lineOptions[answer.line] ?? '';
    field('line').onchange = event => {
      answer.line = Object.keys(lineOptions).find(key => lineOptions[key] === event.target.value) ?? '';
      changed();
    };
  }
  draw();
  if (locked) {
    editor.disabled = true;
    return;
  }
  editor.querySelector('#visual-add').onclick = () => {
    selectedNode = undefined;
    if (circuit) addEdge(nodes.find(i => nodeName(i) === field('a').value), nodes.find(i => nodeName(i) === field('b').value));
    else addPoint(field('px').valueAsNumber, field('py').valueAsNumber);
  };
  board.onclick = event => {
    if (editor.disabled) return;
    const svg = board.querySelector('svg');
    const screen = svg.getScreenCTM();
    if (!screen) return;
    const {x,y} = new DOMPoint(event.clientX,event.clientY).matrixTransform(screen.inverse());
    if (circuit) {
      const node = nodes.find(i => { const [px,py] = coordinate(i); return Math.hypot(px-x,py-y) < 23; });
      if (node === undefined) return;
      if (selectedNode === undefined) {
        selectedNode = node;
        field('a').value = nodeName(node);
        draw('已選 ' + nodeName(node) + '，請選第二端。');
      } else {
        const first = selectedNode;
        selectedNode = undefined;
        field('b').value = nodeName(node);
        addEdge(first,node);
      }
    } else {
      const [maxX,maxY] = q.graph.max;
      addPoint(Math.round((x-box.left)/box.width*maxX), Math.round((box.bottom-y)/box.height*maxY/q.graph.snapY)*q.graph.snapY);
    }
  };
  editor.querySelector('#visual-undo').onclick = () => { marks.pop(); changed(); };
  editor.querySelector('#visual-submit').onclick = () => {
    editor.disabled = true;
    submit(structuredClone(answer));
  };
}
