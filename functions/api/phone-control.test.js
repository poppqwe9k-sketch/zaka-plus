import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePhoneControl, PHONE_CONTROL_FUNCTION_DECLARATIONS } from './phone-control.js';

function makePost(payload) {
  return new Request('https://thaka.local/api/phone-control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

test('declares all 5 phone control FunctionDeclaration tools with OBJECT schemas', () => {
  const names = PHONE_CONTROL_FUNCTION_DECLARATIONS.map((d) => d.name);
  assert.deepEqual(names, ['open_app', 'send_message', 'set_alarm', 'change_device_setting', 'place_call']);
  for (const decl of PHONE_CONTROL_FUNCTION_DECLARATIONS) {
    assert.equal(decl.parameters.type, 'OBJECT');
    assert.ok(Array.isArray(decl.parameters.required));
  }
});

test('handlePhoneControl converts Gemini functionCalls into pending_confirmation Android Intent commands', async () => {
  let receivedToolsCount = 0;

  const res = await handlePhoneControl(
    makePost({ prompt: 'افتح تطبيق واتساب', langCode: 'ar' }),
    { GEMINI_API_KEY: 'AIzaTestKeyForUnitTestsOnly1234567890' },
    async ({ config }) => {
      receivedToolsCount = config?.tools?.[0]?.functionDeclarations?.length || 0;
      return {
        functionCalls: [
          {
            name: 'open_app',
            args: { app_name: 'WhatsApp', action_reason: 'فتح تطبيق واتساب بناءً على طلب المستخدم' }
          }
        ],
        text: ''
      };
    }
  );

  assert.equal(res.status, 200);
  assert.equal(receivedToolsCount, 5);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.commands.length, 1);
  assert.equal(data.commands[0].status, 'pending_confirmation');
  assert.equal(data.commands[0].androidIntent.packageName, 'com.whatsapp');
  assert.ok(data.commands[0].kotlinSnippet.includes('com.whatsapp'));
});

test('handlePhoneControl returns sanitized text when clarification is needed without tool calls', async () => {
  const res = await handlePhoneControl(
    makePost({ prompt: 'اضبط منبه', langCode: 'ar' }),
    { GEMINI_API_KEY: 'AIzaTestKeyForUnitTestsOnly1234567890' },
    async () => ({
      functionCalls: [],
      text: 'في أي ساعة تريد ضبط المنبه؟'
    })
  );

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.commands.length, 0);
  assert.equal(data.reply, 'في أي ساعة تريد ضبط المنبه؟');
});

test('handlePhoneControl hides technical upstream errors cleanly', async () => {
  const res = await handlePhoneControl(
    makePost({ prompt: 'افتح يوتيوب', langCode: 'ar' }),
    { GEMINI_API_KEY: 'AIzaTestKeyForUnitTestsOnly1234567890' },
    async () => {
      const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded for generativelanguage.googleapis.com');
      err.status = 429;
      throw err;
    }
  );

  assert.equal(res.status, 503);
  const data = await res.json();
  assert.equal(data.ok, false);
  assert.equal(data.error.includes('googleapis'), false);
  assert.equal(data.error.includes('RESOURCE_EXHAUSTED'), false);
});
