export const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const hasAudio = q => q.type === 'listening' || q.type === 'dictation';
const normalize = text => text.normalize('NFKC').replace(/[.!?,。？！、]/g, '').trim().replace(/\s+/g, ' ');

export function gradeAnswer(q, answer) {
  if (q.type === 'ordering') return q.answer.every((item, index) => item === answer[index]);
  if (q.type === 'dictation' && !q.options) return normalize(q.answer) === normalize(answer);
  return q.answer === answer;
}

export function answerControls(q, options, lang) {
  const audio = hasAudio(q) ? `<div class="audio-controls">
    <button type="button" data-speed="1">▶ 正常速度</button>
    <button type="button" data-speed="0.75">▶ 慢速</button>
    <button type="button" id="repeat-audio" disabled>重播</button>
    <p id="audio-status" role="status"></p>
    <button type="button" id="skip-audio" hidden>略過這道聆聽題</button>
  </div>` : '';
  if (options) return audio + `<div class="answers" lang="${q.type === 'dictation' ? 'ko' : lang}">
    ${options.map((option, i) => `<button class="answer" type="button"><span aria-hidden="true">${'ABCD'[i]}</span>${escape(option)}</button>`).join('')}
  </div>`;
  if (q.type === 'ordering') return `<div class="ordering">
    <p>依次選擇項目，排好後提交。</p>
    <ol id="chosen-order" aria-live="polite"></ol>
    <div class="actions">${q.shuffledOrder.map((item, i) => `<button type="button" data-order="${i}">${escape(item)}</button>`).join('')}</div>
    <div class="actions"><button type="button" id="undo-order" disabled>撤銷最後一項</button>
    <button type="button" id="submit-order" class="primary" disabled>提交答案</button></div>
  </div>`;
  return audio + `<form id="written-answer">
    <label for="response">你的答案</label>
    <textarea id="response" lang="${q.korean ? 'ko' : lang}" spellcheck="false" rows="3" maxlength="1000" required></textarea>
    <button type="submit" class="primary">提交答案</button>
  </form>`;
}

export function bindControls(root, q, options, submit) {
  if (options) {
    root.querySelectorAll('.answer').forEach((button, i) => {
      button.addEventListener('click', () => submit(options[i]));
    });
  } else if (q.type === 'ordering') {
    const buttons = [...root.querySelectorAll('[data-order]')];
    const chosen = [];
    const undo = root.querySelector('#undo-order');
    const send = root.querySelector('#submit-order');
    function update() {
      root.querySelector('#chosen-order').innerHTML = chosen.map(i => `<li>${escape(q.shuffledOrder[i])}</li>`).join('');
      buttons.forEach((button, i) => { button.disabled = chosen.includes(i); });
      undo.disabled = chosen.length === 0;
      send.disabled = chosen.length !== buttons.length;
    }
    buttons.forEach((button, i) => {
      button.onclick = event => {
        chosen.push(i);
        update();
        if (event.detail === 0) (buttons.find(option => !option.disabled) ?? send).focus({ preventScroll: true });
      };
    });
    undo.onclick = event => {
      const restored = buttons[chosen.pop()];
      update();
      if (event.detail === 0) restored.focus({ preventScroll: true });
    };
    send.onclick = () => submit(chosen.map(i => q.shuffledOrder[i]));
  } else {
    root.querySelector('#written-answer').onsubmit = event => {
      event.preventDefault();
      const value = root.querySelector('#response').value.trim();
      if (value) submit(value);
    };
  }
}

let releaseVoiceListener;
let utterance;

export function stopKoreanAudio() {
  releaseVoiceListener?.();
  releaseVoiceListener = undefined;
  if (utterance) {
    utterance = undefined;
    globalThis.speechSynthesis.cancel();
  }
}

export function bindKoreanAudio(root, q, skip) {
  if (!hasAudio(q)) return;
  const synth = globalThis.speechSynthesis;
  const status = root.querySelector('#audio-status');
  const controls = [...root.querySelectorAll('[data-speed]')];
  const replay = root.querySelector('#repeat-audio');
  const skipButton = root.querySelector('#skip-audio');
  skipButton.onclick = skip;
  let lastRate;
  let timer;

  function voice() {
    return synth?.getVoices().find(v => /^ko(?:[-_]|$)/i.test(v.lang));
  }

  function unavailable() {
    status.textContent = '未能播放韓語。請在裝置設定安裝或啟用韓語語音，或略過本題。';
    skipButton.hidden = false;
  }

  function refresh() {
    if (voice()) {
      clearTimeout(timer);
      status.textContent = '';
      skipButton.hidden = true;
    } else if (synth) {
      status.textContent = '正在載入韓語語音…';
    }
  }

  function play(rate) {
    const selected = voice();
    if (!selected) {
      unavailable();
      return;
    }
    utterance = undefined;
    synth.cancel();
    const next = new SpeechSynthesisUtterance(q.korean.transcript);
    next.lang = 'ko-KR';
    next.voice = selected;
    next.rate = rate;
    next.onend = () => { if (utterance === next) status.textContent = ''; };
    next.onerror = () => { if (utterance === next) unavailable(); };
    utterance = next;
    synth.speak(next);
    status.textContent = rate === 1 ? '正在播放韓語…' : '正在慢速播放韓語…';
    lastRate = rate;
    replay.disabled = false;
  }

  if (synth && globalThis.SpeechSynthesisUtterance) {
    synth.addEventListener('voiceschanged', refresh);
    timer = setTimeout(() => { if (!voice()) unavailable(); }, 2000);
    releaseVoiceListener = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', refresh);
    };
    refresh();
    controls.forEach(button => { button.onclick = () => play(Number(button.dataset.speed)); });
    replay.onclick = () => play(lastRate);
  } else {
    controls.forEach(button => { button.disabled = true; });
    unavailable();
  }
}

export function answerDetails(q) {
  const model = Array.isArray(q.answer) ? q.answer.join(' → ') : q.answer;
  return `<p><strong>參考答案</strong> <span ${q.type === 'dictation' ? 'lang="ko"' : ''}>${escape(model)}</span></p>
    <p>${escape(q.explanation)}</p>
    ${q.rubric ? `<ul class="rubric">${q.rubric.map(item => `<li>${escape(item)}</li>`).join('')}</ul>` : ''}
    ${q.korean ? `<dl class="korean-notes">
      <div><dt>韓語原文</dt><dd lang="ko">${escape(q.korean.transcript)}</dd></div>
      <div><dt>繁中翻譯</dt><dd>${escape(q.korean.translation)}</dd></div>
      <div><dt>詞彙</dt><dd>${q.korean.vocabulary.map(escape).join(' · ')}</dd></div>
      <div><dt>文法</dt><dd>${escape(q.korean.grammar)}</dd></div>
    </dl>` : ''}`;
}
