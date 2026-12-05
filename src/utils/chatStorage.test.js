import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUEST_SCOPE_KEY,
  filterChatsByTitle,
  getUserChatScopeKey,
  mergeStoredChats,
  normalizeSettings,
  prepareChatForFirestore,
  readLocalStorageState,
  shouldPersistChatsForScope,
  stripHeavyAttachmentsForLocalStorage,
  writeLocalStorageState
} from './chatStorage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

test('normalizes legacy settings to default بلس (plus-fast) while preserving plus-max and dark mode default', () => {
  const defaults = normalizeSettings({});
  assert.equal(defaults.darkMode, true);
  assert.equal(defaults.smartCode, false);
  assert.equal(defaults.bugFixer, false);
  assert.equal(defaults.websiteBuilder, false);
  assert.equal(defaults.agentMode, false);
  assert.equal(defaults.phoneControl, false);
  assert.equal(normalizeSettings({ darkMode: false }).darkMode, false);
  assert.equal(normalizeSettings({ smartCode: true }).smartCode, true);
  assert.equal(normalizeSettings({ bugFixer: true }).bugFixer, true);
  assert.equal(normalizeSettings({ websiteBuilder: true }).websiteBuilder, true);
  assert.equal(normalizeSettings({ agentMode: true }).agentMode, true);
  assert.equal(normalizeSettings({ phoneControl: true }).phoneControl, true);

  const migrated = normalizeSettings({
    lang: 'ar',
    darkMode: true,
    selectedModel: 'deepseek-v4-pro'
  });
  assert.equal(migrated.lang, 'ar');
  assert.equal(migrated.darkMode, true);
  assert.equal(migrated.selectedModel, 'plus-fast');
  assert.equal(normalizeSettings({ selectedModel: 'plus-max' }).selectedModel, 'plus-max');
});

test('merges IndexedDB and localStorage chats without losing messages or offline renames', () => {
  const idbChats = [
    {
      id: 'chat-1',
      title: 'أول سؤال',
      createdAt: 100,
      updatedAt: 200,
      messages: [
        { id: 'm1', role: 'user', content: 'مرحبا' },
        { id: 'm2', role: 'assistant', content: 'أهلاً بك!' }
      ]
    }
  ];
  const lsChats = [
    {
      id: 'chat-1',
      title: 'اسم محدث',
      createdAt: 100,
      updatedAt: 200,
      messages: [
        { id: 'm1', role: 'user', content: 'مرحبا' },
        { id: 'm2', role: 'assistant', content: 'أهلاً بك!' }
      ]
    },
    {
      id: 'chat-2',
      title: 'محادثة قديمة',
      createdAt: 50,
      updatedAt: 150,
      messages: [{ id: 'm3', role: 'user', content: 'اختبار' }]
    }
  ];

  const merged = mergeStoredChats(idbChats, lsChats);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'chat-1');
  assert.equal(merged[0].title, 'اسم محدث');
  assert.equal(merged[0].messages.length, 2);
  assert.equal(merged[1].id, 'chat-2');
});

test('strips base64 attachment payloads for compact localStorage fallback', () => {
  const compacted = stripHeavyAttachmentsForLocalStorage([
    {
      id: 'chat-1',
      title: 'صور',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'حلل الصورة',
          attachments: [{ name: 'photo.png', mimeType: 'image/png', data: 'data:image/png;base64,AAA' }]
        }
      ]
    }
  ]);

  assert.equal(compacted[0].messages[0].attachments[0].name, 'photo.png');
  assert.equal(compacted[0].messages[0].attachments[0].data, undefined);
});

test('filters saved chats by title with Arabic and case-insensitive normalization', () => {
  const chats = [
    { id: '1', title: 'أفكار مشروع ذكاء اصطناعي' },
    { id: '2', title: 'خطة السفر إلى الرياض' },
    { id: '3', title: 'React Performance Tips' }
  ];

  assert.equal(filterChatsByTitle(chats, '').length, 3);
  assert.equal(filterChatsByTitle(chats, '   ').length, 3);
  assert.deepEqual(
    filterChatsByTitle(chats, 'افكار').map((c) => c.id),
    ['1']
  );
  assert.deepEqual(
    filterChatsByTitle(chats, 'الرياض').map((c) => c.id),
    ['2']
  );
  assert.deepEqual(
    filterChatsByTitle(chats, 'react').map((c) => c.id),
    ['3']
  );
  assert.deepEqual(filterChatsByTitle(chats, 'غير موجود'), []);
});

test('isolates chat storage completely between distinct user UIDs and guest scope', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const scopeA = getUserChatScopeKey('uid-user-a');
    const scopeB = getUserChatScopeKey('uid-user-b');
    const guestScope = getUserChatScopeKey('');

    assert.equal(scopeA, 'user:uid-user-a');
    assert.equal(scopeB, 'user:uid-user-b');
    assert.equal(guestScope, GUEST_SCOPE_KEY);

    writeLocalStorageState(
      {
        chats: [{ id: 'cA', title: 'محادثة المستخدم أ', createdAt: 10, updatedAt: 20, messages: [{ id: 'm1', role: 'user', content: 'سري' }] }],
        activeChatId: 'cA',
        settings: { lang: 'ar', darkMode: true }
      },
      scopeA
    );

    const stateA = readLocalStorageState(scopeA);
    const stateB = readLocalStorageState(scopeB);
    const stateGuest = readLocalStorageState(guestScope);

    assert.equal(stateA.chats.length, 1);
    assert.equal(stateA.chats[0].title, 'محادثة المستخدم أ');
    assert.equal(stateB.chats.length, 0);
    assert.equal(stateB.activeChatId, null);
    assert.equal(stateGuest.chats.length, 0);
    assert.equal(stateGuest.activeChatId, null);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('shouldPersistChatsForScope prevents writing old chats into a newly switched account', () => {
  assert.equal(shouldPersistChatsForScope('user:uid-a', 'user:uid-a'), true);
  assert.equal(shouldPersistChatsForScope('user:uid-b', 'user:uid-a'), false);
  assert.equal(shouldPersistChatsForScope('guest', 'user:uid-a'), false);
  assert.equal(shouldPersistChatsForScope('user:uid-a', null), false);
});

test('prepareChatForFirestore produces rule-compliant UserChat payload without base64 blobs or undefined fields', () => {
  const prepared = prepareChatForFirestore(
    {
      id: 'chat-123',
      title: '  تحليل ملف مهم  ',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'مرحبا',
          createdAt: 1001,
          attachments: [{ name: 'doc.pdf', mimeType: 'application/pdf', data: 'data:application/pdf;base64,HUGE' }]
        },
        {
          id: 'm2',
          role: 'assistant',
          type: 'image',
          prompt: 'قمر',
          englishPrompt: 'moon',
          imageUrl: 'https://example.com/moon.jpg',
          imageLoading: true,
          imageError: false,
          sources: [
            { title: 'Google News', uri: 'https://news.google.com/article' },
            { title: 'Bad Link', uri: 'javascript:alert(1)' }
          ],
          createdAt: 1500
        }
      ]
    },
    'uid-owner-1'
  );

  assert.equal(prepared.id, 'chat-123');
  assert.equal(prepared.ownerUid, 'uid-owner-1');
  assert.equal(prepared.title, 'تحليل ملف مهم');
  assert.equal(prepared.createdAtMs, 1000);
  assert.equal(prepared.updatedAtMs, 2000);
  assert.equal(prepared.messages.length, 2);
  assert.equal(prepared.messages[0].attachments[0].name, 'doc.pdf');
  assert.equal(prepared.messages[0].attachments[0].data, undefined);
  assert.equal(prepared.messages[1].imageLoading, false);
  assert.equal(prepared.messages[1].sources.length, 1);
  assert.equal(prepared.messages[1].sources[0].uri, 'https://news.google.com/article');
  assert.equal('undefinedKey' in prepared.messages[0], false);
  assert.equal(normalizeSettings({ selectedModel: 'plus-fast' }).selectedModel, 'plus-fast');
  assert.equal(normalizeSettings({ selectedModel: 'plus-max' }).selectedModel, 'plus-max');
});

test('prepareChatForFirestore preserves compact mapMeta while stripping raw places catalogs', () => {
  const prepared = prepareChatForFirestore(
    {
      id: 'chat-map-1',
      title: 'أقرب مطعم',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: 'm-map',
          role: 'assistant',
          content: 'إليك أقرب المطاعم القريبة من موقعك:',
          createdAt: 1800,
          mapData: {
            query: 'أقرب مطعم',
            intentType: 'nearby',
            center: { lat: 24.7136, lng: 46.6753 },
            userLocation: { lat: 24.713, lng: 46.675 },
            places: [{ id: 'place-1', displayName: 'مطعم النخيل', formattedAddress: 'الرياض' }],
            route: { distanceText: '2.1 km' }
          }
        }
      ]
    },
    'uid-map-owner'
  );

  assert.equal(prepared.messages.length, 1);
  assert.deepEqual(prepared.messages[0].mapMeta, {
    query: 'أقرب مطعم',
    intentType: 'nearby',
    center: { lat: 24.7136, lng: 46.6753 },
    userLocation: { lat: 24.713, lng: 46.675 }
  });
  assert.equal('places' in prepared.messages[0].mapMeta, false);
  assert.equal('route' in prepared.messages[0].mapMeta, false);
});

test('prepareChatForFirestore preserves sanitized agentTask timeline and downloadable files', () => {
  const prepared = prepareChatForFirestore(
    {
      id: 'chat-agent-1',
      title: 'مهمة وكيل',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: 'm-agent',
          role: 'assistant',
          content: '## التقرير النهائي\n\nاكتمل التحليل.',
          createdAt: 1900,
          agentTask: {
            goal: 'تحليل أسعار السوق',
            status: 'completed',
            maxSteps: 8,
            steps: [
              {
                stepNumber: 1,
                plan: 'البحث عن الأسعار',
                toolName: 'web_search',
                toolArgsSummary: 'market pricing',
                status: 'completed',
                resultSummary: 'النتيجة 100 دولار',
                sources: [{ title: 'Source', uri: 'https://example.com' }],
                createdAt: 1850
              }
            ],
            files: [
              {
                id: 'f-1',
                filename: 'summary.txt',
                content: 'ملخص البيانات'
              }
            ]
          }
        }
      ]
    },
    'uid-agent-owner'
  );

  assert.equal(prepared.messages.length, 1);
  assert.equal(prepared.messages[0].agentTask.status, 'completed');
  assert.equal(prepared.messages[0].agentTask.steps.length, 1);
  assert.equal(prepared.messages[0].agentTask.steps[0].toolName, 'web_search');
  assert.equal(prepared.messages[0].agentTask.files[0].filename, 'summary.txt');
});

test('prepareChatForFirestore preserves compact videoTask metadata while stripping blob URLs and converting active poll states', () => {
  const prepared = prepareChatForFirestore(
    {
      id: 'chat-video-1',
      title: 'توليد فيديو',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: 'm-vid-1',
          role: 'assistant',
          content: '',
          createdAt: 1800,
          videoTask: {
            interactionId: 'int_abc_1234',
            prompt: 'موجة بحر هادئة عند الغروب',
            aspectRatio: '9:16',
            duration: '8s',
            status: 'completed',
            pollCount: 3,
            videoUrl: 'blob:http://localhost:3000/1234',
            mimeType: 'video/mp4',
            createdAt: 1700,
            completedAt: 1800
          }
        },
        {
          id: 'm-vid-2',
          role: 'assistant',
          content: '',
          createdAt: 1900,
          videoTask: {
            interactionId: 'int_abc_5678',
            prompt: 'مدينة مستقبلية',
            aspectRatio: '16:9',
            duration: '10s',
            status: 'polling',
            pollCount: 1,
            createdAt: 1850
          }
        }
      ]
    },
    'uid-video-owner'
  );

  assert.equal(prepared.messages.length, 2);
  assert.equal(prepared.messages[0].videoTask.interactionId, 'int_abc_1234');
  assert.equal(prepared.messages[0].videoTask.aspectRatio, '9:16');
  assert.equal(prepared.messages[0].videoTask.duration, '8s');
  assert.equal(prepared.messages[0].videoTask.status, 'completed');
  assert.equal('videoUrl' in prepared.messages[0].videoTask, false);
  assert.equal(prepared.messages[1].videoTask.status, 'cancelled');
});

test('prepareChatForFirestore preserves sanitized phoneControlTask and halts executing commands on sync', () => {
  const prepared = prepareChatForFirestore(
    {
      id: 'chat-phone-1',
      title: 'فتح واتساب',
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: 'm-pc-1',
          role: 'assistant',
          content: 'يرجى تأكيد فتح تطبيق واتساب.',
          createdAt: 1900,
          phoneControlTask: {
            goal: 'افتح واتساب',
            status: 'executing',
            commands: [
              {
                commandId: 'pc_1',
                toolName: 'open_app',
                status: 'executing',
                riskLevel: 'low',
                actionTitle: 'فتح تطبيق WhatsApp',
                actionSummary: 'تشغيل التطبيق',
                targetSummary: 'WhatsApp (com.whatsapp)',
                params: { app_name: 'WhatsApp' },
                androidIntent: { action: 'android.intent.action.MAIN', packageName: 'com.whatsapp' },
                kotlinSnippet: 'startActivity(intent)',
                jsonPayload: '{}'
              }
            ]
          }
        }
      ]
    },
    'uid-phone-owner'
  );

  assert.equal(prepared.messages.length, 1);
  assert.equal(prepared.messages[0].phoneControlTask.status, 'stopped_emergency');
  assert.equal(prepared.messages[0].phoneControlTask.commands[0].status, 'stopped_emergency');
  assert.equal(prepared.messages[0].phoneControlTask.commands[0].androidIntent.packageName, 'com.whatsapp');
});



