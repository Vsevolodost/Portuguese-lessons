const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const policy = import(pathToFileURL(path.join(__dirname, 'frontend/src/save-policy.ts')).href);
const failure = (status) => Object.assign(new Error('API error'), { status });

test('conflict 409 is blocking and keeps the existing explanation', async () => {
  const { classifySaveError, failureStatus } = await policy;
  for (const error of [failure(409), { status: '409' }]) {
    assert.equal(failureStatus(error), 409);
    const result = classifySaveError(error);
    assert.equal(result.kind, 'conflict');
    assert.equal(result.retry, false);
    assert.match(result.message, /другом устройстве/);
    assert.match(result.message, /Загрузи/);
  }
});

test('400, 413 and 422 are permanent and never retried as a network outage', async () => {
  const { classifySaveError } = await policy;
  for (const status of [400, 413, 422]) {
    const result = classifySaveError(failure(status));
    assert.equal(result.kind, 'permanent', String(status));
    assert.equal(result.retry, false, String(status));
    assert.match(result.message, /Сохранение отклонено/);
    assert.match(result.message, /Скопируй текст/);
    assert.match(result.message, /загрузи сохранённую версию/i);
    assert.doesNotMatch(result.message, /Проверь интернет/);
  }
});

test('expired session or forbidden access 401/403 is blocking with sign-in guidance', async () => {
  const { classifySaveError } = await policy;
  for (const status of [401, 403]) {
    const result = classifySaveError(failure(status));
    assert.equal(result.kind, 'auth', String(status));
    assert.equal(result.retry, false, String(status));
    assert.match(result.message, /Войди снова/);
    assert.match(result.message, /загрузи сохранённые ответы/);
  }
});

test('network errors and transient HTTP statuses stay retryable', async () => {
  const { classifySaveError, failureStatus } = await policy;
  const errors = [
    new TypeError('Failed to fetch'),
    new Error('network'),
    null,
    undefined,
    {},
    { status: 0 },
    failure(200),
    failure(204),
    failure(302),
    failure(408),
    failure(425),
    failure(429),
    failure(500),
    failure(502),
    failure(503),
    failure(504),
  ];
  for (const error of errors) {
    const result = classifySaveError(error);
    assert.equal(result.kind, 'retry', JSON.stringify(error));
    assert.equal(result.retry, true);
    assert.match(result.message, /Проверь интернет/);
    assert.match(result.message, /Повторим сохранение автоматически/);
  }
  assert.equal(failureStatus({ status: 0 }), undefined);
});

test('other client errors are permanent but use a generic explanation', async () => {
  const { classifySaveError } = await policy;
  for (const status of [404, 405, 410, 418, 499]) {
    const result = classifySaveError(failure(status));
    assert.equal(result.kind, 'permanent', String(status));
    assert.equal(result.retry, false, String(status));
    assert.match(result.message, /Сервер отклонил сохранение/);
  }
});

test('reload requires confirmation for queued or in-flight unsaved changes only', async () => {
  const { reloadNeedsConfirmation } = await policy;
  assert.equal(reloadNeedsConfirmation({ name: 'Ana' }, false), true, 'pending snapshot');
  assert.equal(reloadNeedsConfirmation(null, true), true, 'PUT already in flight');
  assert.equal(reloadNeedsConfirmation(undefined, true), true, 'retry in flight without pending');
  assert.equal(reloadNeedsConfirmation(null, false), false, 'server copy is current');
  assert.equal(reloadNeedsConfirmation(undefined, false), false);
});
