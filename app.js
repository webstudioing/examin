import { tickets } from '/tickets.js';
const main = document.querySelector('#main'),
  head = document.querySelector('#headerStatus'),
  notice = document.querySelector('#notice');
const E = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const starter =
  '#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n';
const KEY = 'examin-demo-bank512-v2',
  DURATION = 600000;
let session = load(),
  timer = null,
  editor = null,
  audio = null,
  noticeTimer = null,
  renderVersion = 0,
  running = false;
function load() {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (
      x &&
      typeof x.name === 'string' &&
      Number.isInteger(x.ticket) &&
      x.ticket >= 0 &&
      x.ticket < 512 &&
      Number.isFinite(x.deadline) &&
      typeof x.code === 'string'
    )
      return x;
  } catch {}
  return null;
}
function store() {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {}
}
let warmedAt = 0, warming = null;
const PENDING = KEY + '-pending';
function warmTicket() {
  if (warming || Date.now() - warmedAt < 45000) return;
  warmedAt = Date.now();
  warming = fetch('/api/ticket', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
    .then(r => { if (!r.ok) warmedAt = 0; })
    .catch(() => { warmedAt = 0; })
    .finally(() => { warming = null; });
}
let pending = null;
function requestFor(name) {
  try {
    pending ??= JSON.parse(sessionStorage.getItem(PENDING) || 'null');
  } catch {}
  if (!pending || pending.name !== name || typeof pending.id !== 'string') {
    pending = { name, id: crypto.randomUUID() };
    try { sessionStorage.setItem(PENDING, JSON.stringify(pending)); } catch {}
  }
  return pending.id;
}
function clearPending() {
  pending = null;
  try { sessionStorage.removeItem(PENDING); } catch {}
}
async function nextTicket(requestId) {
  let r;
  try {
    r = await fetch('/api/ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
      signal: AbortSignal.timeout(15000)
    });
  } catch (e) {
    throw Error(e.name === 'TimeoutError' || e.name === 'AbortError'
      ? 'Сервер отвечает слишком долго. Нажми ещё раз — билет не потеряется.'
      : 'Проверь подключение к интернету и попробуй ещё раз.');
  }
  const j = await r.json();
  if (!r.ok) throw Error(j.error || 'Не удалось получить билет');
  if (!Number.isInteger(j.ticket) || j.ticket < 0 || j.ticket >= 512)
    throw Error('Некорректный билет');
  return j.ticket;
}
function ticket(n) {
  return tickets[n];
}

function questionMarkup(t, i) {
  const n = t.number - 1,
    k = i === 0 ? Math.floor(n / 16) + 1 : (n % 32) + 1,
    j = i === 0 ? n % 16 : Math.floor(n / 32);
  const letter = String.fromCharCode(65 + ((k - 1) % 26));
  const a = [
    ['Как объявить целочисленную переменную x со значением ' + k + '? Что означает её тип?'],
    ['Чем константа отличается от обычной переменной?', 'const int days = ' + (k + 3) + ';'],
    ['Что выведет этот код? Почему?', 'cout << ' + (k + 7) + ' / 3;'],
    ['Каков результат выражения? Что означает оператор %?', k + 11 + ' % 5'],
    [
      'Чему равно x после выполнения кода? Объясни оператор +=.',
      'int x = ' + k + ';\nx += 7;'
    ],
    ['Что выведет этот код?', 'int x = ' + k + ';\ncout << x++;\ncout << " " << x;'],
    ['Что выведет этот код?', 'int x = ' + (k + 2) + ';\ncout << --x;'],
    ['Какой тип данных подходит для температуры ' + (k / 2 + 0.25) + ' °C? Почему?'],
    ['Как считать целое число в переменную n и вывести значение n + ' + k + '?'],
    [
      'Чем отличаются эти переменные?',
      "char c = '" + letter + '\';\nstring s = "' + letter + k + '";'
    ],
    [
      'Как вывести число ' +
        k +
        ' и слово C++ на двух отдельных строках? Объясни управляющую последовательность.',
      '\\n'
    ],
    [
      'Что выведет код? Зачем здесь fixed?',
      'cout << fixed << setprecision(2)\n     << ' + (k + 0.126) + ';'
    ],
    [
      'Зачем нужен заголовок <cmath>? Каков результат выражения?',
      'sqrt(' + (k + 1) * (k + 1) + ')'
    ],
    ['Что вернёт вызов size()? Что он измеряет?', 'string s = "cpp' + k + '";\ns.size();'],
    [
      'Как прочитать строку с пробелами? Почему cin >> s не подходит? Пример:',
      '"Student ' + k + '"'
    ],
    [
      'Зачем подключают <iostream>? Что означает std::cout в этом примере?',
      '#include <iostream>\nstd::cout << ' + k + ';'
    ]
  ];
  const b = [
    [
      'Что выведет код? Объясни выбор ветви.',
      'if (' + k + ' > 16)\n    cout << "A";\nelse\n    cout << "B";'
    ],
    ['Каков результат выражения? Как работает &&?', '(' + k + ' >= 8 && ' + k + ' <= 20)'],
    [
      'Каков результат выражения? Как работает оператор ||?',
      '(' + k + ' < 10 || ' + k + ' > 25)'
    ],
    [
      'Какое значение получим? Как работает тернарный оператор?',
      k + ' % 2 == 0 ? "EVEN" : "ODD"'
    ],
    [
      'Сколько раз выполнится цикл? Назови три части его заголовка.',
      'for (int i = 0; i < ' + k + '; ++i)'
    ],
    [
      'Что выведет этот код?',
      'int i = ' + k + ';\nwhile (i < ' + (k + 3) + ') {\n    cout << i << " ";\n    ++i;\n}'
    ],
    [
      'Сколько раз выполнится цикл? Чем do while отличается от while?',
      'int i = ' + k + ';\ndo {\n    ++i;\n} while (i < ' + k + ');'
    ],
    [
      'Что выведет этот код?',
      'for (int i = ' +
        k +
        '; i < ' +
        (k + 4) +
        '; ++i) {\n    if (i == ' +
        (k + 2) +
        ') break;\n    cout << i << " ";\n}'
    ],
    [
      'Что выведет этот код?',
      'for (int i = ' +
        k +
        '; i < ' +
        (k + 4) +
        '; ++i) {\n    if (i == ' +
        (k + 1) +
        ') continue;\n    cout << i << " ";\n}'
    ],
    [
      'Внешний цикл выполняется ' +
        k +
        ' раз, внутренний — 3 раза на каждой итерации. Сколько раз выполнится тело внутреннего цикла?'
    ],
    ['Какой индекс у последнего элемента массива? Почему?', 'int a[' + (k + 2) + '];'],
    [
      'Что выведет этот код?',
      'int a[3] = {' + k + ', ' + (k + 2) + ', ' + (k + 5) + '};\ncout << a[1];'
    ],
    [
      'Сколько элементов в массиве? Как обратиться к последнему элементу?',
      'int a[2][' + (k + 1) + '];'
    ],
    [
      'Что выведет этот код?',
      'switch (' +
        k +
        ' % 3) {\n    case 0: cout << "A"; break;\n    case 1: cout << "B"; break;\n    default: cout << "C";\n}'
    ],
    [
      'Как найти меньшее из чисел ' +
        k +
        ' и ' +
        (k + 4) +
        ' с помощью min? Какую библиотеку нужно подключить?'
    ],
    ['Что выведет этот код? Для чего нужен заголовок <cstdlib>?', 'cout << abs(-' + k + ');']
  ];
  const [prompt, code] = (i === 0 ? a : b)[j] || [t.questions[i]];
  return (
    '<h2 class="questionprompt">' +
    E(prompt) +
    '</h2>' +
    (code ? '<pre class="snippet"><code>' + E(code) + '</code></pre>' : '')
  );
}
function taskMarkup(t, compact = false) {
  const n = t.number - 1,
    k = Math.floor(n / 32) + 1,
    j = n % 32;
  const rows = [
    [
      'Школьные принадлежности',
      'Есть ' + (k + 2) + ' карандашей, а также тетради и ручки. Найди общее число предметов.',
      'Два целых числа от 0 до 1000: количество тетрадей и ручек.',
      'Одно целое число — общее количество предметов.'
    ],
    [
      'Количество яблок',
      'В первой сумке ' +
        (k + 10) +
        ' яблок, во второй — n яблок. Посчитай, сколько яблок в обеих сумках.',
      'Одно целое число n (0 ≤ n ≤ 1000).',
      'Одно целое число — общее количество яблок.'
    ],
    [
      'Покупка в буфете',
      'Булочка стоит 25 ₽, сок — 35 ₽, шоколадка — 50 ₽. На покупку действует скидка ' +
        k +
        '%. Рассчитай стоимость покупки со скидкой и разность между 10 000 ₽ и этой стоимостью.',
      'Три целых числа от 0 до 100: количества булочек, соков и шоколадок.',
      'Стоимость и остаток денег через пробел, с двумя знаками после точки. Если денег не хватает, остаток отрицательный.'
    ],
    [
      'Обмен значений',
      'Поменяй значения a и b местами с помощью третьей переменной. Затем увеличь новое a на ' +
        k +
        '.',
      'Два целых числа a и b от −1000 до 1000.',
      'Значения a и b после обмена и прибавления, через пробел.'
    ],
    [
      'Три переменные',
      'Вычисли b = a + ' + k + ' и c = a + b.',
      'Целое число a от −1000 до 1000.',
      'Значения b и c через пробел.'
    ],
    [
      'Стоимость курсов',
      'При полной оплате действует скидка ' +
        (k + 4) +
        '%. Найди итоговую стоимость всех курсов.',
      'Стоимость одного курса (1–100000 ₽) и количество курсов (1–20).',
      'Итоговая цена с двумя знаками после точки.'
    ],
    [
      'Покупка учебников',
      'Уменьши общую стоимость трёх учебников на 15%, затем начисли ' +
        k +
        '% налога на сумму со скидкой. Округли до ближайшей копейки (половину копейки вверх).',
      'Три целые цены от 1 до 10000.',
      'Итоговая стоимость с двумя знаками после точки.'
    ],
    [
      'Частное и остаток',
      'Раздели n на ' + (k + 2) + '. Найди целую часть и остаток.',
      'Целое число n от 0 до 100000.',
      'Целая часть и остаток через пробел.'
    ],
    [
      'Цифры числа',
      'Запиши цифры четырёхзначного числа в обратном порядке. К сумме его цифр прибавь ' +
        k +
        '.',
      'Одно положительное четырёхзначное число.',
      'Цифры в обратном порядке без пробелов, затем через пробел увеличенная сумма цифр.'
    ],
    [
      'Среднее арифметическое',
      'Найди среднее арифметическое двух введённых чисел и константы ' + k + '.',
      'Два целых числа от −1000 до 1000.',
      'Среднее с двумя знаками после точки.'
    ],
    [
      'Инкремент',
      'Увеличь x с помощью оператора ++ ровно ' + k + ' раз.',
      'Целое число x от −1000 до 1000.',
      'Полученное значение x.'
    ],
    [
      'Возрастной допуск',
      'Определи, достиг ли человек возраста ' +
        (k + 14) +
        ' лет. Используй if или тернарный оператор.',
      'Целое число от 0 до 120 — возраст.',
      'YES, если возраст не меньше ' + (k + 14) + ', иначе NO.'
    ],
    [
      'Проверка интервала',
      'Проверь, принадлежит ли x закрытому интервалу [' +
        k +
        ', ' +
        (k + 20) +
        ']. Используй &&.',
      'Целое число x от −1000 до 1000.',
      'YES, если принадлежит, иначе NO.'
    ],
    [
      'Наибольшее число',
      'Найди максимум среди трёх введённых чисел и константы ' + k + '.',
      'Три целых числа от −1000 до 1000.',
      'Наибольшее число.'
    ],
    [
      'Наименьшее число',
      'Найди минимум среди трёх введённых чисел и константы ' + -k + '.',
      'Три целых числа от −1000 до 1000.',
      'Наименьшее число.'
    ],
    [
      'Гипотенуза',
      'Один катет прямоугольного треугольника равен ' +
        (k + 2) +
        '. Вычисли гипотенузу с помощью hypot или sqrt.',
      'Второй катет — вещественное число от 1 до 100.',
      'Гипотенуза с двумя знаками после точки.'
    ],
    [
      'Округление частного',
      'Раздели x на ' + (k + 1) + '. Найди округление вниз (floor) и вверх (ceil).',
      'Положительное вещественное число x, не более 1000.',
      'Два результата через пробел: floor, затем ceil.'
    ],
    [
      'Префикс строки',
      'Добавь в начало строки ' + k + ' символов *.',
      'Строка из латинских букв и пробелов.',
      'Полученная строка и её длина на отдельных строках.'
    ],
    [
      'Длина строки',
      'Определи длину строки и проверь, не меньше ли она ' + k + '.',
      'Строка из латинских букв и пробелов длиной не более 100.',
      'Длина, затем через пробел YES или NO.'
    ],
    [
      'Регистрация участника',
      'Участие длится ' + k + ' дней. Выведи сведения об участнике.',
      'ФИО одной строкой (латиница и пробелы), затем 0 или 1 — нужен ли сертификат.',
      'ФИО, количество дней и YES/NO для сертификата на отдельных строках.'
    ],
    [
      'Стоимость услуги',
      'Коды услуг 1, 2 и 3 соответствуют ценам ' +
        (k + 10) +
        ', ' +
        (k + 20) +
        ' и ' +
        (k + 30) +
        ' ₽. Используй switch.',
      'Одно целое число — код услуги.',
      'Цена услуги или ERROR для другого кода.'
    ],
    [
      'Количество кратных чисел',
      'Используй for, чтобы посчитать числа от 1 до n, кратные ' + (k + 1) + '.',
      'Целое число n от 1 до 1000.',
      'Количество таких чисел.'
    ],
    [
      'Обратный отсчёт',
      'Выведи числа от n до ' + k + ' включительно в убывающем порядке. Используй while.',
      'Целое число n (' + k + ' ≤ n ≤ 100).',
      'Числа через пробел.'
    ],
    [
      'Сумма последовательности',
      'Сложи числа до первого отрицательного, затем прибавь ' +
        k +
        '. Используй while и break.',
      'Последовательность целых чисел от 0 до 1000, завершённая отрицательным числом.',
      'Итоговая сумма без отрицательного числа.'
    ],
    [
      'Пропуск кратных чисел',
      'Найди сумму чисел от 1 до n, кроме кратных ' + (k + 1) + '. Используй continue.',
      'Целое число n от 1 до 100.',
      'Полученная сумма.'
    ],
    [
      'Удаление буквы',
      'Удали все буквы ' +
        String.fromCharCode(96 + k) +
        ' из слова. Используй цикл и continue.',
      'Слово из строчных латинских букв.',
      'Оставшееся слово.'
    ],
    [
      'Сумма массива',
      'Сохрани числа в одномерном массиве и найди их сумму.',
      'Ровно ' + (k + 2) + ' целых чисел от −1000 до 1000.',
      'Сумма введённых чисел.'
    ],
    [
      'Элементы выше порога',
      'Сохрани числа в массиве. Подсчитай элементы, строго большие ' + k + '.',
      'Целое n от 1 до 100, затем n целых чисел от −1000 до 1000.',
      'Количество элементов, превышающих ' + k + '.'
    ],
    [
      'Максимум массива',
      'Сохрани числа в массиве и найди максимум с помощью цикла.',
      'Ровно ' + (k + 2) + ' целых чисел от −1000 до 1000.',
      'Наибольший элемент.'
    ],
    [
      'Суммы строк матрицы',
      'Дана матрица из двух строк и ' + (k + 1) + ' столбцов. Найди сумму каждой строки.',
      'Ровно ' + 2 * (k + 1) + ' целых чисел от −1000 до 1000, по строкам матрицы.',
      'Две суммы через пробел.'
    ],
    [
      'Таблица умножения на ' + k,
      'Используй цикл for, чтобы вывести первые n произведений числа ' +
        k +
        ': от ' +
        k +
        ' × 1 до ' +
        k +
        ' × n.',
      'Целое число n от 1 до 20.',
      'Произведения через пробел.'
    ],
    [
      'Прямоугольник',
      'Выведи прямоугольник из символов # высотой h и шириной ' +
        (k + 1) +
        '. Используй вложенные циклы.',
      'Целое число h от 1 до 20.',
      'h строк, в каждой ' + (k + 1) + ' символов #.'
    ]
  ];
  const [title, condition, input, output] = rows[j] || [t.task[0], t.task[1], '', ''];
  return (
    '<h2 class="tasktitle">' +
    E(title) +
    '</h2><p class="taskcondition">' +
    E(condition) +
    '</p><div class="taskdetails"><div><h3>Входные данные</h3><p>' +
    E(input) +
    '</p></div><div><h3>Выходные данные</h3><p>' +
    E(output) +
    '</p></div></div>' +
    (compact
      ? ''
      : '<div class="examples"><div><div class="small">Пример ввода</div><pre>' +
        E(t.task[2]) +
        '</pre></div><div><div class="small">Пример вывода</div><pre>' +
        E(t.task[3]) +
        '</pre></div></div>')
  );
}

function toast(s) {
  notice.textContent = s;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.textContent = ''), 4500);
}
function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}
function signal() {
  try {
    if (!audio || audio.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime + i * 0.27;
      o.type = 'sine';
      o.frequency.value = 740;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + 0.18);
    }
  } catch {}
}
let lockedDialog = null,
  lockedScroll = 0;
function releaseDialog(d) {
  if (lockedDialog !== d) return;
  lockedDialog = null;
  document.documentElement.classList.remove('dialog-open');
  document.body.classList.remove('dialog-open');
  document.body.style.top = '';
  window.scrollTo(0, lockedScroll);
}
function openDialog(d) {
  if (!d || d.open) return;
  if (lockedDialog) {
    const previous = lockedDialog;
    previous.close();
    releaseDialog(previous);
  }
  lockedScroll = window.scrollY;
  lockedDialog = d;
  document.body.style.top = '-' + lockedScroll + 'px';
  document.documentElement.classList.add('dialog-open');
  document.body.classList.add('dialog-open');
  d.addEventListener('close', () => releaseDialog(d), { once: true });
  try {
    d.showModal();
  } catch (e) {
    releaseDialog(d);
    throw e;
  }
}
function closeDialog(d) {
  if (!d) return;
  if (d.open) d.close();
  releaseDialog(d);
}
let headerObserver = null;
function stop() {
  headerObserver?.disconnect();
  headerObserver = null;
  if (lockedDialog) closeDialog(lockedDialog);
  clearInterval(timer);
  timer = null;
  if (editor?.destroy) editor.destroy();
  editor = null;
  renderVersion++;
  running = false;
}
function go(path, replace = false) {
  if (location.pathname !== path)
    history[replace ? 'replaceState' : 'pushState']({}, '', path);
  render();
}

function finishTime() {
  return session && session.deadline <= Date.now();
}
function modal(title, body, primary, secondary = '') {
  return (
    '<dialog id="modal"><div class="modalbody"><h2>' +
    E(title) +
    '</h2>' +
    body +
    '<div class="modalactions">' +
    (secondary
      ? '<button id="modalCancel" class="secondary">' + E(secondary) + '</button>'
      : '') +
    '<button class="primary" id="modalConfirm">' +
    E(primary) +
    '</button></div></div></dialog>'
  );
}
function showModal(confirmFn, focusConfirm = true) {
  const d = document.getElementById('modal'),
    cancel = document.getElementById('modalCancel'),
    primary = document.getElementById('modalConfirm');
  if (cancel) {
    cancel.onclick = () => closeDialog(d);
    cancel.autofocus = !focusConfirm;
  }
  primary.autofocus = focusConfirm;
  primary.onclick = () => {
    closeDialog(d);
    confirmFn();
  };
  openDialog(d);
  (focusConfirm ? primary : cancel)?.focus({ preventScroll: true });
}
async function results() {
  if (!session) {
    go('/', true);
    return;
  }
  if (!finishTime()) {
    go('/exam', true);
    return;
  }
  stop();
  head.textContent = '';
  document.title = 'EXAMIN — ответы';
  const version = renderVersion;
  const t = ticket(session.ticket);
  const showResultsMessage = (message) => {
    main.innerHTML = '<section class="workspace results"><section class="panel"><div class="inner"><h2>Ответы</h2><p class="answer">' + E(message) + '</p><div class="actions"><button id="backExam" class="secondary">К билету</button><button id="retryAnswers" class="primary">Проверить снова</button></div></div></section></section>';
    document.getElementById('backExam').onclick = () => go('/exam');
    document.getElementById('retryAnswers').onclick = () => results();
  };
  if (!session.requestId) {
    showResultsMessage('Этот билет получен до обновления. Его код и задания сохранены. Для просмотра ответов воспользуйтесь исходным кодом проекта либо начните новый экзамен.');
    const retry = document.getElementById('retryAnswers');
    retry.textContent = 'Новый экзамен';
    retry.onclick = () => { session = null; store(); go('/'); };
    return;
  }
  showResultsMessage('Загружаем ответы…');
  document.getElementById('retryAnswers').disabled = true;
  let answerData;
  try {
    const response = await fetch('/api/ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'answers', requestId: session.requestId }),
      signal: AbortSignal.timeout(15000)
    });
    answerData = await response.json();
    if (version !== renderVersion) return;
    if (!response.ok) {
      const left = answerData.remaining;
      showResultsMessage(Number.isFinite(left) ? 'Ответы откроются через ' + Math.floor(left / 60) + ' мин. ' + left % 60 + ' сек.' : answerData.error || 'Не удалось получить ответы.');
      return;
    }
    if (answerData.ticket !== session.ticket || !Array.isArray(answerData.answers) || typeof answerData.solution !== 'string') throw Error('Некорректные ответы');
  } catch {
    if (version === renderVersion) showResultsMessage('Не удалось загрузить ответы. Проверь подключение и повтори запрос.');
    return;
  }
  const correct = answerData.solution;
  main.innerHTML =
    '<section class="workspace results"><div class="examhead"><div><h1>Ответы</h1><div class="student">' +
    E(session.name) +
    ' · Билет №' +
    t.number +
    '</div></div><div class="complete">Экзамен завершён</div></div><div class="columns"><section class="panel ticketpanel"><div class="inner">' +
    t.questions
      .map(
        (q, i) =>
          '<div class="question"><span class="qnumber">' +
          (i + 1) +
          '</span>' +
          questionMarkup(t, i) +
          '<p class="answer">' +
          E(answerData.answers[i]) +
          '</p></div>'
      )
      .join('') +
    '<div class="task"><span class="qnumber">3</span>' +
    taskMarkup(t) +
    '</div></div></section><section class="panel"><div class="panelhead">Практическое задание</div><div class="compare"><div class="codecaption">Твой код</div><pre class="codeview">' +
    E(session.code || 'Нет решения') +
    '</pre><div class="codecaption">Пример решения</div><pre class="codeview">' +
    E(correct) +
    '</pre></div></section></div><div class="footer"><button class="secondary" id="backExam">К билету</button><button class="primary" id="new">Новый экзамен</button></div></section>';
  document.getElementById('backExam').onclick = () => go('/exam');
  document.getElementById('new').onclick = () => {
    session = null;
    store();
    go('/');
  };
}
function home() {
  stop();
  head.textContent = '';
  document.title = 'EXAMIN — экзамен';
  main.innerHTML =
    '<section class="home"><div class="start"><h1>Твой билет</h1>' +
    (session && session.deadline > Date.now()
      ? '<div class="resume"><span>Билет №' +
        (session.ticket + 1) +
        ' в процессе</span><button class="secondary" id="resume">Продолжить</button></div>'
      : '') +
    '<form id="start"><label for="fullname">ФИО</label><input id="fullname" name="fullname" autocomplete="name" maxlength="120" placeholder="Фамилия Имя Отчество" required value="' +
    E(session && session.deadline > Date.now() ? session.name : '') +
    '"><button class="primary" type="submit">Получить билет</button></form></div>' +
    modal(
      'Перед началом',
      '<div class="duration">10 минут на экзамен</div><ul class="rules"><li>Два вопроса — устный ответ</li><li>Одна задача — решение на C++</li></ul><p>Таймер запустится после нажатия кнопки.</p>',
      'Начать экзамен',
      'Отмена'
    ) +
    '</section>';
  document.getElementById('resume')?.addEventListener('click', () => {
    unlockAudio();
    go('/exam');
  });
  document.getElementById('start').onsubmit = (e) => {
    e.preventDefault();
    const n = document.getElementById('fullname').value.trim().replace(/\s+/g, ' ');
    if (n.length < 3 || !/\p{L}/u.test(n)) {
      toast('Укажи ФИО');
      return;
    }
    warmTicket();
    import('/editor.js').catch(() => {});
    showModal(async () => {
      unlockAudio();
      const button = document.querySelector('#start button');
      if (!button || button.disabled) return;
      const requestId = requestFor(n);
      const version = renderVersion;
      button.disabled = true;
      button.innerHTML = '<span class="loading-ring" aria-hidden="true"></span>Получаем билет…';
      button.setAttribute('aria-busy', 'true');
      try {
        const t = await nextTicket(requestId);
        if (version !== renderVersion) return;
        const startedAt = Date.now();
        session = {
          name: n,
          ticket: t,
          requestId,
          startedAt,
          deadline: startedAt + DURATION,
          code: starter,
          input: ticket(t).task[2],
          alerted: false,
          lastOutput: ''
        };
        store();
        clearPending();
        go('/exam');
      } catch (e) {
        if (version === renderVersion) toast(e.message);
      } finally {
        button.disabled = false;
        button.textContent = 'Получить билет';
        button.removeAttribute('aria-busy');
      }
    });
  };
  warmTicket();
  document.getElementById('fullname').addEventListener('focus', warmTicket);
}
function exam() {
  if (!session) {
    go('/', true);
    return;
  }
  stop();
  const version = renderVersion,
    t = ticket(session.ticket),
    expired = session.deadline <= Date.now();
  head.textContent = '';
  document.title = 'EXAMIN — билет №' + t.number;
  main.innerHTML =
    '<section class="workspace exam-workspace"><div class="examhead examsticky"><div><h1>Билет №' +
    t.number +
    '</h1><div class="student">' +
    E(session.name) +
    '</div></div><div class="timerbox"><div id="timer" class="timer" aria-label="Оставшееся время">10:00</div><div class="progress"><span id="progress"></span></div></div></div><div id="expired" class="expired" role="status" hidden><strong>Время вышло</strong></div><div class="mobiletabs" role="group" aria-label="Раздел экзамена"><button class="active" id="ticketTab" aria-pressed="true">Билет</button><button id="codeTab" aria-pressed="false">Код</button></div><div class="exam-scroll" id="examScroll"><div class="columns" id="columns" data-tab="ticket"><section class="panel ticketpanel"><div class="inner">' +
    t.questions
      .map(
        (q, i) =>
          '<div class="question"><span class="qnumber">' +
          (i + 1) +
          '</span><span class="questiontype">Теория</span>' +
          questionMarkup(t, i) +
          '</div>'
      )
      .join('') +
    '<div class="task"><span class="qnumber">3</span><span class="questiontype">Практика</span>' +
    taskMarkup(t) +
    '</div></div></section><section class="panel editorpanel"><div class="panelhead">main.cpp <span class="small">GCC 13.2 / C++17</span></div><details class="taskref"><summary>Условие задачи</summary><div class="taskrefbody">' +
    taskMarkup(t, true) +
    '</div></details><div class="editorwrap"><div class="gutter" id="gutter">1</div><textarea class="editor" id="code" aria-label="Редактор C++" maxlength="30000" spellcheck="false" autocapitalize="off" autocomplete="off">' +
    E(session.code) +
    '</textarea></div><div class="inner"><div class="io"><div><label for="stdin">Входные данные</label><textarea id="stdin" maxlength="8000" spellcheck="false">' +
    E(session.input ?? t.task[2]) +
    '</textarea></div><div><label for="output">Консоль</label><pre id="output" class="output" role="status">' +
    E(session.lastOutput || 'Нет вывода') +
    '</pre></div></div><div class="actions"><span id="saveStatus" class="small"></span><button class="secondary" id="retry" hidden>Повторить</button><button class="primary" id="run">Запустить</button></div></div></section></div><div class="footer"><button class="secondary" id="finish">Завершить экзамен</button><button class="primary" id="answers" hidden>Показать ответы</button></div></div></section><dialog id="timeDialog"><div class="modalbody"><h2>Время вышло</h2><p>Покажи преподавателю билет и код.</p><div class="modalactions"><button class="secondary" id="ack">К билету</button><button class="primary" id="showAnswers">Показать ответы</button></div></div></dialog>' +
    modal('Завершить экзамен?', '<p id="finishRemaining"></p>', 'Завершить', 'Продолжить');
  const examHeader = main.querySelector('.examsticky'),
    workspace = examHeader.closest('.workspace');
  const syncHeader = () =>
    workspace.style.setProperty(
      '--examhead-height',
      Math.ceil(examHeader.getBoundingClientRect().height) + 'px'
    );
  syncHeader();
  if (typeof ResizeObserver === 'function') {
    headerObserver = new ResizeObserver(syncHeader);
    headerObserver.observe(examHeader);
  }
  const code = document.getElementById('code'),
    gutter = document.getElementById('gutter'),
    out = document.getElementById('output'),
    run = document.getElementById('run'),
    retry = document.getElementById('retry'),
    stdin = document.getElementById('stdin');
  function lines() {
    gutter.textContent = Array.from(
      { length: code.value.split('\n').length },
      (_, i) => i + 1
    ).join('\n');
    gutter.scrollTop = code.scrollTop;
  }
  function changed() {
    if (session.deadline <= Date.now()) return;
    session.code = code.value;
    store();
    lines();
  }
  code.addEventListener('input', changed);
  code.addEventListener('scroll', () => (gutter.scrollTop = code.scrollTop));
  code.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !code.readOnly) {
      e.preventDefault();
      code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
      changed();
    }
  });
  lines();
  stdin.addEventListener('input', () => {
    session.input = stdin.value;
    store();
  });
  code.readOnly = expired;
  import('/editor.js')
    .then(({ mount }) => {
      if (version !== renderVersion || !code.isConnected) return;
      editor = mount(code, changed);
      editor.setReadOnly(session.deadline <= Date.now());
    })
    .catch(() => {});
  function tick() {
    if (version !== renderVersion) return;
    const ms = Math.max(0, session.deadline - Date.now()),
      s = Math.ceil(ms / 1000),
      el = document.getElementById('timer');
    el.textContent =
      String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    el.classList.toggle('danger', s <= 120);
    const finishDialog = document.getElementById('modal');
    if (finishDialog?.open)
      document.getElementById('finishRemaining').textContent = 'Осталось ' + el.textContent;
    const progress = document.getElementById('progress');
    progress.style.width = (100 * ms) / DURATION + '%';
    progress.parentElement.classList.toggle('danger', s <= 60);
    if (ms <= 0) {
      if (finishDialog?.open) closeDialog(finishDialog);
      clearInterval(timer);
      code.readOnly = true;
      editor?.setReadOnly(true);
      document.getElementById('expired').hidden = false;
      document.getElementById('finish').hidden = true;
      document.getElementById('answers').hidden = false;
      if (!running) run.innerHTML = 'Проверить код';
      if (!session.alerted) {
        session.alerted = true;
        store();
        signal();
        const d = document.getElementById('timeDialog');
        if (d.showModal) openDialog(d);
      }
    }
  }
  document.getElementById('ack').onclick = () =>
    closeDialog(document.getElementById('timeDialog'));
  document.getElementById('showAnswers').onclick = () => {
    closeDialog(document.getElementById('timeDialog'));
    go('/answers');
  };
  document.getElementById('answers').onclick = () => go('/answers');
  const examScroll = document.getElementById('examScroll'),
    columns = document.getElementById('columns'),
    scrollPositions = { ticket: 0, code: 0 },
    mobileLayout = matchMedia('(max-width:760px)');
  function tab(t) {
    const previous = columns.dataset.tab;
    if (previous === t) return;
    if (mobileLayout.matches) scrollPositions[previous] = examScroll.scrollTop;
    columns.dataset.tab = t;
    document.getElementById('ticketTab').classList.toggle('active', t === 'ticket');
    document.getElementById('codeTab').classList.toggle('active', t === 'code');
    document.getElementById('ticketTab').setAttribute('aria-pressed', String(t === 'ticket'));
    document.getElementById('codeTab').setAttribute('aria-pressed', String(t === 'code'));
    if (mobileLayout.matches) examScroll.scrollTop = scrollPositions[t] || 0;
  }
  document.getElementById('ticketTab').onclick = () => tab('ticket');
  document.getElementById('codeTab').onclick = () => {
    unlockAudio();
    tab('code');
  };
  let compileAttempt = null, retryRun = false;
  run.onclick = async () => {
    if (running) return;
    unlockAudio();
    if (!code.value.trim()) {
      toast('Введи программу');
      return;
    }
    const reuse = retryRun && compileAttempt?.code === code.value && compileAttempt?.input === stdin.value;
    retryRun = false;
    if (!reuse) compileAttempt = { code: code.value, input: stdin.value, requestId: crypto.randomUUID() };
    running = true;
    run.disabled = true;
    retry.hidden = true;
    run.innerHTML = '<span class="loading-ring" aria-hidden="true"></span>Выполняется…';
    out.classList.remove('error');
    out.textContent = 'Выполняется…';
    const controller = new AbortController(),
      timeout = setTimeout(() => controller.abort(), 18000);
    try {
      const r = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(compileAttempt),
        signal: controller.signal
      });
      if (r.status === 408 || r.status === 504) {
        retry.hidden = false;
        throw Error('Время ожидания истекло. Попробуй ещё раз.');
      }
      let j;
      try {
        j = await r.json();
      } catch (e) {
        if (controller.signal.aborted) throw e;
        throw Error('Сервер вернул некорректный ответ. Попробуй ещё раз.');
      }
      if (version !== renderVersion) return;
      if (!r.ok) throw Error(j.error || 'Ошибка сервера. Попробуй ещё раз.');
      out.textContent =
        (j.status || (!j.ok ? 'Ошибка компиляции или выполнения' : 'Выполнено')) +
        '\n' +
        (j.output || '');
      out.classList.toggle('error', !j.ok);
      session.lastOutput = out.textContent;
      store();
    } catch (e) {
      if (version === renderVersion) {
        const timedOut = controller.signal.aborted || e.name === 'AbortError';
        const network = !timedOut && e instanceof TypeError;
        out.textContent = timedOut
          ? 'Время ожидания истекло (18 секунд). Попробуй ещё раз.'
          : network
            ? 'Ошибка сети. Проверь подключение к интернету.'
            : e.message;
        out.classList.add('error');
        retry.hidden = !(network || timedOut || e.message.includes('Время ожидания'));
      }
    } finally {
      clearTimeout(timeout);
      if (version === renderVersion) {
        running = false;
        run.disabled = false;
        run.innerHTML = '' + (session.deadline <= Date.now() ? 'Проверить код' : 'Запустить');
      }
    }
  };
  retry.onclick = () => { retryRun = true; run.click(); };
  document.getElementById('finish').onclick = () => {
    document.getElementById('finishRemaining').textContent =
      'Осталось ' + document.getElementById('timer').textContent;
    showModal(() => {
      session.deadline = Date.now();
      session.alerted = false;
      store();
      tick();
    }, false);
  };
  timer = setInterval(tick, 250);
  tick();
}
function render() {
  if (location.pathname === '/exam') exam();
  else if (location.pathname === '/answers') results();
  else if (location.pathname === '/') home();
  else go('/', true);
}
document.querySelector('.brand').addEventListener('click', (e) => {
  e.preventDefault();
  go('/');
});
window.addEventListener('popstate', render);
document.addEventListener('visibilitychange', () => {
  if (
    !document.hidden &&
    location.pathname === '/exam' &&
    session &&
    session.deadline <= Date.now() &&
    !session.alerted
  )
    exam();
});
render();
