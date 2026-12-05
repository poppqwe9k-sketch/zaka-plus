import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPhoneControlTaskTransition,
  buildAndroidIntentCommand,
  buildSimulationResult,
  isPhoneControlCommandIntent,
  resolveAndroidAppPackage,
  sanitizePhoneControlTask
} from './phoneControl.js';

test('resolveAndroidAppPackage maps Arabic and English app names to Android packages', () => {
  assert.deepEqual(resolveAndroidAppPackage('واتساب'), {
    appName: 'واتساب',
    packageName: 'com.whatsapp'
  });
  assert.deepEqual(resolveAndroidAppPackage('YouTube'), {
    appName: 'YouTube',
    packageName: 'com.google.android.youtube'
  });
  assert.equal(resolveAndroidAppPackage('MyNotes', 'com.example.notes').packageName, 'com.example.notes');
});

test('buildAndroidIntentCommand produces structured Android Intents & Kotlin code for all tools', () => {
  const openCmd = buildAndroidIntentCommand('open_app', { app_name: 'Telegram' }, 'ar');
  assert.equal(openCmd.status, 'pending_confirmation');
  assert.equal(openCmd.androidIntent.packageName, 'org.telegram.messenger');
  assert.ok(openCmd.kotlinSnippet.includes('getLaunchIntentForPackage'));

  const alarmCmd = buildAndroidIntentCommand('set_alarm', { hour: 7, minute: 30, label: 'الفجر' }, 'ar');
  assert.equal(alarmCmd.androidIntent.action, 'android.intent.action.SET_ALARM');
  assert.equal(alarmCmd.androidIntent.extras['android.intent.extra.alarm.HOUR'], 7);
  assert.equal(alarmCmd.androidIntent.extras['android.intent.extra.alarm.MINUTES'], 30);
  assert.ok(alarmCmd.kotlinSnippet.includes('AlarmClock.ACTION_SET_ALARM'));

  const msgCmd = buildAndroidIntentCommand('send_message', {
    recipient: 'أحمد',
    platform: 'whatsapp',
    message_text: 'مرحباً'
  }, 'ar');
  assert.equal(msgCmd.riskLevel, 'high');
  assert.equal(msgCmd.androidIntent.packageName, 'com.whatsapp');
  assert.ok(msgCmd.kotlinSnippet.includes('Intent.ACTION_SEND'));

  const settingCmd = buildAndroidIntentCommand('change_device_setting', {
    setting_key: 'عدم الإزعاج',
    value: 'on'
  }, 'ar');
  assert.equal(settingCmd.androidIntent.action, 'android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS');

  const callCmd = buildAndroidIntentCommand('place_call', { phone_or_contact: '+9647701234567' }, 'en');
  assert.equal(callCmd.androidIntent.action, 'android.intent.action.DIAL');
  assert.equal(callCmd.androidIntent.uri, 'tel:+9647701234567');
});

test('applyPhoneControlTaskTransition handles approve, simulation_complete, cancel, and emergency_stop', () => {
  const cmd = buildAndroidIntentCommand('set_alarm', { hour: 8, minute: 0, label: 'Work' }, 'en');
  let task = { goal: 'Set alarm for 8 AM', status: 'pending_confirmation', commands: [cmd] };

  task = applyPhoneControlTaskTransition(task, 'approve', 'en');
  assert.equal(task.status, 'executing');
  assert.equal(task.commands[0].status, 'executing');

  task = applyPhoneControlTaskTransition(task, 'simulation_complete', 'en');
  assert.equal(task.status, 'simulated_executed');
  assert.equal(task.commands[0].status, 'simulated_executed');
  assert.ok(task.commands[0].simulation.simulationMessage.includes('Simulated'));

  const cancelled = applyPhoneControlTaskTransition(
    { goal: 'Open WhatsApp', status: 'pending_confirmation', commands: [cmd] },
    'cancel',
    'ar'
  );
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.commands[0].status, 'cancelled');

  const stopped = applyPhoneControlTaskTransition(
    { goal: 'Open WhatsApp', status: 'executing', commands: [cmd] },
    'emergency_stop',
    'ar'
  );
  assert.equal(stopped.status, 'stopped_emergency');
  assert.equal(stopped.commands[0].status, 'stopped_emergency');
});

test('isPhoneControlCommandIntent detects imperative phone commands and ignores explanatory questions', () => {
  assert.equal(isPhoneControlCommandIntent('افتح تطبيق واتساب'), true);
  assert.equal(isPhoneControlCommandIntent('اضبط منبه الساعة 7:30'), true);
  assert.equal(isPhoneControlCommandIntent('أرسل رسالة إلى أحمد'), true);
  assert.equal(isPhoneControlCommandIntent('فعّل البلوتوث'), true);
  assert.equal(isPhoneControlCommandIntent('open whatsapp'), true);
  assert.equal(isPhoneControlCommandIntent('set alarm for 7 am'), true);
  assert.equal(isPhoneControlCommandIntent('كيف أضبط المنبه في أندرويد؟'), false);
  assert.equal(isPhoneControlCommandIntent('ما هو نظام أندرويد؟'), false);
  assert.equal(isPhoneControlCommandIntent('explain how bluetooth works'), false);
});

test('sanitizePhoneControlTask sanitizes payloads safely for Firestore and local storage', () => {
  const cmd = buildAndroidIntentCommand('open_app', { app_name: 'Chrome' }, 'ar');
  const sim = buildSimulationResult(cmd, 'ar');
  const cleaned = sanitizePhoneControlTask(
    {
      goal: 'افتح كروم',
      status: 'executing',
      commands: [{ ...cmd, status: 'executing', simulation: sim }]
    },
    { forFirestore: true }
  );
  assert.equal(cleaned.status, 'stopped_emergency');
  assert.equal(cleaned.commands[0].status, 'stopped_emergency');
  assert.equal(cleaned.commands[0].simulation.environment, 'browser_simulation');
});
