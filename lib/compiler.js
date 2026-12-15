const endpoint = 'https://wandbox.org/api/compile.json';
export async function execute(code, input) {
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      compiler: 'gcc-13.2.0',
      code,
      stdin: input,
      save: false,
      options: 'warning,cpp-pedantic,cpp17'
    }),
    signal: AbortSignal.timeout(14000)
  });
  if (!r.ok) throw Error('Сервис GCC: HTTP ' + r.status);
  const j = await r.json();
  if (j.status == null && !j.signal) throw Error('Компилятор не вернул статус');
  const compileError = j.compiler_error || '',
    programError = j.program_error || '',
    stdout = j.program_output || '';
  return {
    ok: String(j.status) === '0' && !j.signal,
    status: j.signal
      ? 'Ошибка выполнения: ' + j.signal
      : String(j.status) === '0'
        ? 'Выполнено'
        : compileError
          ? 'Ошибка компиляции'
          : 'Ошибка выполнения',
    output:
      [stdout, compileError, programError, j.signal]
        .filter(Boolean)
        .join('\n')
        .slice(0, 24000) || '(нет вывода)',
    stdout: stdout.slice(0, 16000),
    exitCode: j.status ?? null
  };
}
