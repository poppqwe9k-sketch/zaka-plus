import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAgent } from './agent.js';

function parseSseEvents(rawText) {
  return rawText
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block.startsWith('data:'))
    .map((block) => JSON.parse(block.slice(5).trim()));
}

test('handleAgent executes multi-step Function Calling across web_search, read_url, calculator, and create_text_file and streams timeline + final report', async () => {
  let agentTurn = 0;
  const subToolCalls = [];

  const mockGenerate = async ({ contents, config, phase }) => {
    if (phase === 'agent_tool_subcall') {
      subToolCalls.push(config.tools);
      const textPrompt = contents?.[0]?.parts?.[0]?.text || '';
      if (textPrompt.includes('https://example.com/pricing')) {
        return {
          text: 'سعر الباقة السنوية هو 120 دولار مع خصم 20%.',
          candidates: [
            {
              content: { role: 'model', parts: [{ text: 'سعر الباقة السنوية هو 120 دولار.' }] },
              urlContextMetadata: {
                urlMetadata: [{ retrievedUrl: 'https://example.com/pricing', urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' }]
              }
            }
          ]
        };
      }
      return {
        text: 'متوسط سعر المنافسين يتراوح بين 100 و150 دولار.',
        candidates: [
          {
            content: { role: 'model', parts: [{ text: 'ملخص البحث.' }] },
            groundingMetadata: {
              groundingChunks: [{ web: { uri: 'https://competitors.example.org/report', title: 'Competitor Benchmark' } }]
            }
          }
        ]
      };
    }

    agentTurn += 1;
    if (agentTurn === 1) {
      return {
        functionCalls: [
          { id: 'call-1', name: 'web_search', args: { plan_step: 'البحث عن أسعار المنافسين', query: 'average saas price 2026' } }
        ],
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                { thought: true, thoughtSignature: 'sig-1' },
                { functionCall: { id: 'call-1', name: 'web_search', args: { plan_step: 'البحث عن أسعار المنافسين', query: 'average saas price 2026' } } }
              ]
            }
          }
        ]
      };
    }
    if (agentTurn === 2) {
      return {
        functionCalls: [
          { id: 'call-2', name: 'read_url', args: { plan_step: 'قراءة صفحة الأسعار', url: 'https://example.com/pricing', focus: 'الباقة السنوية' } },
          { id: 'call-3', name: 'calculator', args: { plan_step: 'حساب السعر بعد الخصم', expression: '120 * (1 - 20%)' } }
        ],
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                { functionCall: { id: 'call-2', name: 'read_url', args: { plan_step: 'قراءة صفحة الأسعار', url: 'https://example.com/pricing', focus: 'الباقة السنوية' } } },
                { functionCall: { id: 'call-3', name: 'calculator', args: { plan_step: 'حساب السعر بعد الخصم', expression: '120 * (1 - 20%)' } } }
              ]
            }
          }
        ]
      };
    }
    if (agentTurn === 3) {
      return {
        functionCalls: [
          { id: 'call-4', name: 'create_text_file', args: { plan_step: 'حفظ التقرير كملف قابل للتنزيل', filename: 'pricing-report.md', content: '# ملخص الأسعار\nالسعر الصافي: 96 دولار' } }
        ],
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ functionCall: { id: 'call-4', name: 'create_text_file', args: { plan_step: 'حفظ التقرير كملف قابل للتنزيل', filename: 'pricing-report.md', content: '# ملخص الأسعار\nالسعر الصافي: 96 دولار' } } }]
            }
          }
        ]
      };
    }
    return {
      text: '## التقرير النهائي\n\n- السعر الصافي بعد خصم 20%: **96** دولار.\n- تم حفظ التقرير في الملف `pricing-report.md`.',
      candidates: [{ content: { role: 'model', parts: [{ text: '## التقرير النهائي' }] } }]
    };
  };

  const req = new Request('https://example.com/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      goal: 'ابحث عن أسعار المنافسين، اقرأ صفحة التسعير، احسب السعر بعد الخصم، وأنشئ ملف ملخص.',
      selectedModel: 'super'
    })
  });

  const res = await handleAgent(req, { GEMINI_API_KEY: 'AIzaTestKey' }, { generateFn: mockGenerate });
  assert.equal(res.status, 200);
  const events = parseSseEvents(await res.text());

  const stepResults = events.filter((e) => e.type === 'step_result');
  assert.equal(stepResults.length, 4);
  assert.equal(stepResults[0].step.toolName, 'web_search');
  assert.equal(stepResults[0].step.sources[0].uri, 'https://competitors.example.org/report');
  assert.equal(stepResults[1].step.toolName, 'read_url');
  assert.equal(stepResults[2].step.toolName, 'calculator');
  assert.ok(stepResults[2].step.resultSummary.includes('96'));
  assert.equal(stepResults[3].step.toolName, 'create_text_file');
  assert.equal(stepResults[3].file.filename, 'pricing-report.md');

  const finalEvent = events.find((e) => e.type === 'final_report');
  assert.ok(finalEvent);
  assert.equal(finalEvent.steps.length, 4);
  assert.equal(finalEvent.files.length, 1);
  assert.ok(finalEvent.report.includes('التقرير النهائي'));
  assert.equal(subToolCalls.some((t) => Array.isArray(t) && t[0]?.googleSearch), true);
  assert.equal(subToolCalls.some((t) => Array.isArray(t) && t[0]?.urlContext), true);
});

test('handleAgent enforces maximum 8 steps and still produces a structured final report', async () => {
  let calls = 0;
  const mockGenerate = async ({ config }) => {
    calls += 1;
    if (!config.tools) {
      return { text: '## التقرير النهائي بعد 8 خطوات\n\nاكتملت الحسابات.' };
    }
    return {
      functionCalls: [
        { id: `step-${calls}`, name: 'calculator', args: { plan_step: `حساب خطوة ${calls}`, expression: `${calls} * 10` } }
      ],
      candidates: [
        {
          content: {
            role: 'model',
            parts: [{ functionCall: { id: `step-${calls}`, name: 'calculator', args: { plan_step: `حساب خطوة ${calls}`, expression: `${calls} * 10` } } }]
          }
        }
      ]
    };
  };

  const req = new Request('https://example.com/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal: 'نفّذ سلسلة حسابات طويلة' })
  });

  const res = await handleAgent(req, { GEMINI_API_KEY: 'AIzaTestKey' }, { generateFn: mockGenerate });
  const events = parseSseEvents(await res.text());
  const finalEvent = events.find((e) => e.type === 'final_report');
  assert.ok(finalEvent);
  assert.equal(finalEvent.steps.length, 8);
  assert.ok(finalEvent.report.includes('التقرير النهائي'));
});
