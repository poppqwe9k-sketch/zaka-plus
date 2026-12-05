export const PHONE_CONTROL_TOOL_NAMES = Object.freeze([
  'open_app',
  'send_message',
  'set_alarm',
  'change_device_setting',
  'place_call'
]);

export const APP_PACKAGE_CATALOG = Object.freeze([
  { aliases: ['whatsapp', 'واتساب', 'واتس', 'الواتساب'], name: 'WhatsApp', packageName: 'com.whatsapp' },
  { aliases: ['telegram', 'تليجرام', 'تيليجرام', 'تلغرام'], name: 'Telegram', packageName: 'org.telegram.messenger' },
  { aliases: ['youtube', 'يوتيوب', 'اليوتيوب'], name: 'YouTube', packageName: 'com.google.android.youtube' },
  { aliases: ['camera', 'كاميرا', 'الكاميرا'], name: 'Camera', packageName: 'com.android.camera' },
  { aliases: ['settings', 'اعدادات', 'إعدادات', 'الإعدادات', 'الضبط'], name: 'Settings', packageName: 'com.android.settings' },
  { aliases: ['chrome', 'كروم', 'المتصفح', 'جوجل كروم'], name: 'Chrome', packageName: 'com.android.chrome' },
  { aliases: ['maps', 'خرائط', 'خرائط جوجل', 'google maps'], name: 'Google Maps', packageName: 'com.google.android.apps.maps' },
  { aliases: ['gmail', 'جيميل', 'البريد'], name: 'Gmail', packageName: 'com.google.android.gm' },
  { aliases: ['clock', 'الساعة', 'المنبه', 'alarm'], name: 'Clock', packageName: 'com.google.android.deskclock' },
  { aliases: ['spotify', 'سبوتيفاي'], name: 'Spotify', packageName: 'com.spotify.music' },
  { aliases: ['instagram', 'انستقرام', 'إنستغرام', 'انستا'], name: 'Instagram', packageName: 'com.instagram.android' },
  { aliases: ['calendar', 'التقويم'], name: 'Google Calendar', packageName: 'com.google.android.calendar' },
  { aliases: ['notes', 'الملاحظات', 'keep'], name: 'Google Keep', packageName: 'com.google.android.keep' },
  { aliases: ['calculator', 'الحاسبة', 'آلة حاسبة'], name: 'Calculator', packageName: 'com.google.android.calculator' },
  { aliases: ['phone', 'الهاتف', 'الاتصال'], name: 'Phone', packageName: 'com.google.android.dialer' }
]);

const SETTING_ACTION_MAP = Object.freeze({
  wifi: {
    action: 'android.settings.WIFI_SETTINGS',
    labelAr: 'الواي فاي (Wi-Fi)',
    labelEn: 'Wi-Fi',
    riskLevel: 'low'
  },
  bluetooth: {
    action: 'android.settings.BLUETOOTH_SETTINGS',
    labelAr: 'البلوتوث (Bluetooth)',
    labelEn: 'Bluetooth',
    riskLevel: 'low'
  },
  dnd: {
    action: 'android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS',
    labelAr: 'وضع عدم الإزعاج (Do Not Disturb)',
    labelEn: 'Do Not Disturb',
    riskLevel: 'low'
  },
  brightness: {
    action: 'android.settings.DISPLAY_SETTINGS',
    labelAr: 'سطوع الشاشة',
    labelEn: 'Screen Brightness',
    riskLevel: 'low'
  },
  volume: {
    action: 'android.settings.SOUND_SETTINGS',
    labelAr: 'مستوى الصوت',
    labelEn: 'Device Volume',
    riskLevel: 'low'
  },
  airplane_mode: {
    action: 'android.settings.AIRPLANE_MODE_SETTINGS',
    labelAr: 'وضع الطيران',
    labelEn: 'Airplane Mode',
    riskLevel: 'medium'
  },
  flashlight: {
    action: 'android.hardware.camera2.CameraManager.setTorchMode',
    labelAr: 'كشاف الهاتف (Flashlight)',
    labelEn: 'Flashlight',
    riskLevel: 'low'
  },
  location: {
    action: 'android.settings.LOCATION_SOURCE_SETTINGS',
    labelAr: 'خدمات الموقع (GPS)',
    labelEn: 'Location (GPS)',
    riskLevel: 'medium'
  }
});

function createCommandId() {
  return `pc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function resolveAndroidAppPackage(rawName = '', packageHint = '') {
  const cleanHint = typeof packageHint === 'string' ? packageHint.trim() : '';
  const cleanName = typeof rawName === 'string' ? rawName.trim() : '';
  const normalized = cleanName.toLowerCase();

  for (const entry of APP_PACKAGE_CATALOG) {
    if (entry.aliases.some((alias) => normalized === alias || normalized.includes(alias))) {
      return {
        appName: cleanName || entry.name,
        packageName: cleanHint && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(cleanHint)
          ? cleanHint
          : entry.packageName
      };
    }
  }

  const slug = normalized.replace(/[^a-z0-9]+/g, '') || 'customapp';
  const fallbackPkg = cleanHint && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(cleanHint)
    ? cleanHint
    : `com.android.app.${slug}`;
  return {
    appName: cleanName || 'App',
    packageName: fallbackPkg
  };
}

function pad2(n) {
  return String(Math.max(0, Math.trunc(Number(n) || 0))).padStart(2, '0');
}

function normalizeAlarmClock(rawHour, rawMinute) {
  const hour = Math.max(0, Math.min(23, Math.trunc(Number(rawHour) || 0)));
  const minute = Math.max(0, Math.min(59, Math.trunc(Number(rawMinute) || 0)));
  return { hour, minute, formatted: `${pad2(hour)}:${pad2(minute)}` };
}

function normalizeSettingKey(rawKey = '') {
  const lower = String(rawKey || '').trim().toLowerCase();
  if (lower.includes('wifi') || lower.includes('واي')) return 'wifi';
  if (lower.includes('blue') || lower.includes('بلوتوث')) return 'bluetooth';
  if (lower.includes('dnd') || lower.includes('disturb') || lower.includes('ازعاج') || lower.includes('إزعاج')) return 'dnd';
  if (lower.includes('bright') || lower.includes('سطوع') || lower.includes('إضاءة')) return 'brightness';
  if (lower.includes('vol') || lower.includes('sound') || lower.includes('صوت')) return 'volume';
  if (lower.includes('air') || lower.includes('طيران')) return 'airplane_mode';
  if (lower.includes('flash') || lower.includes('torch') || lower.includes('كشاف')) return 'flashlight';
  if (lower.includes('loc') || lower.includes('gps') || lower.includes('موقع')) return 'location';
  return 'wifi';
}

export function buildAndroidIntentCommand(toolName, rawArgs = {}, langCode = 'ar') {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const isArabic = langCode === 'ar';
  const commandId = createCommandId();
  const reason = typeof args.action_reason === 'string' ? args.action_reason.trim().slice(0, 220) : '';

  switch (toolName) {
    case 'open_app': {
      const resolved = resolveAndroidAppPackage(args.app_name, args.package_hint);
      const androidIntent = {
        action: 'android.intent.action.MAIN',
        category: 'android.intent.category.LAUNCHER',
        packageName: resolved.packageName,
        extras: {
          appName: resolved.appName
        }
      };
      const kotlinSnippet = [
        `val intent = packageManager.getLaunchIntentForPackage("${resolved.packageName}")`,
        `intent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)`,
        `if (intent != null) startActivity(intent)`
      ].join('\n');
      return {
        commandId,
        toolName: 'open_app',
        status: 'pending_confirmation',
        riskLevel: 'low',
        actionTitle: isArabic ? `فتح تطبيق ${resolved.appName}` : `Open ${resolved.appName}`,
        actionSummary: reason || (isArabic
          ? `تشغيل التطبيق ${resolved.appName} عبر حزمة أندرويد الرسمية.`
          : `Launch ${resolved.appName} via Android package manager.`),
        targetSummary: `${resolved.appName} (${resolved.packageName})`,
        params: { app_name: resolved.appName, package_name: resolved.packageName },
        androidIntent,
        kotlinSnippet,
        jsonPayload: JSON.stringify({ commandId, tool: 'open_app', androidIntent }, null, 2)
      };
    }

    case 'send_message': {
      const recipient = typeof args.recipient === 'string' && args.recipient.trim()
        ? args.recipient.trim().slice(0, 120)
        : (isArabic ? 'جهة اتصال' : 'Contact');
      const platformRaw = typeof args.platform === 'string' ? args.platform.trim().toLowerCase() : 'sms';
      const platform = platformRaw.includes('whats') || platformRaw.includes('واتس')
        ? 'whatsapp'
        : (platformRaw.includes('tele') || platformRaw.includes('تلي') ? 'telegram' : 'sms');
      const messageText = typeof args.message_text === 'string'
        ? args.message_text.trim().slice(0, 500)
        : '';

      const targetPkg = platform === 'whatsapp'
        ? 'com.whatsapp'
        : (platform === 'telegram' ? 'org.telegram.messenger' : 'com.android.mms');
      const uri = platform === 'sms'
        ? `smsto:${encodeURIComponent(recipient)}`
        : (platform === 'whatsapp'
          ? `https://wa.me/?text=${encodeURIComponent(messageText)}`
          : `tg://msg?text=${encodeURIComponent(messageText)}`);

      const androidIntent = {
        action: platform === 'sms' ? 'android.intent.action.SENDTO' : 'android.intent.action.SEND',
        packageName: targetPkg,
        uri,
        type: 'text/plain',
        extras: {
          recipient,
          platform,
          'android.intent.extra.TEXT': messageText
        }
      };

      const kotlinSnippet = platform === 'sms'
        ? [
            `val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${recipient}")).apply {`,
            `  putExtra("sms_body", "${messageText.replace(/"/g, '\\"')}")`,
            `}`,
            `startActivity(intent)`
          ].join('\n')
        : [
            `val intent = Intent(Intent.ACTION_SEND).apply {`,
            `  type = "text/plain"`,
            `  setPackage("${targetPkg}")`,
            `  putExtra(Intent.EXTRA_TEXT, "${messageText.replace(/"/g, '\\"')}")`,
            `}`,
            `startActivity(intent)`
          ].join('\n');

      const platformLabel = platform === 'whatsapp' ? 'WhatsApp' : (platform === 'telegram' ? 'Telegram' : 'SMS');
      return {
        commandId,
        toolName: 'send_message',
        status: 'pending_confirmation',
        riskLevel: 'high',
        actionTitle: isArabic ? `إرسال رسالة عبر ${platformLabel}` : `Send ${platformLabel} Message`,
        actionSummary: reason || (isArabic
          ? `تجهيز وإرسال رسالة إلى ${recipient} عبر ${platformLabel}.`
          : `Send a message to ${recipient} via ${platformLabel}.`),
        targetSummary: `${recipient} · ${platformLabel}`,
        params: { recipient, platform: platformLabel, message_text: messageText },
        androidIntent,
        kotlinSnippet,
        jsonPayload: JSON.stringify({ commandId, tool: 'send_message', androidIntent }, null, 2)
      };
    }

    case 'set_alarm': {
      const clock = normalizeAlarmClock(args.hour, args.minute);
      const label = typeof args.label === 'string' && args.label.trim()
        ? args.label.trim().slice(0, 80)
        : (isArabic ? 'منبه Plus AI' : 'Plus AI Alarm');
      const repeatDays = Array.isArray(args.repeat_days)
        ? args.repeat_days.map((d) => String(d).trim()).filter(Boolean).slice(0, 7)
        : [];
      const androidIntent = {
        action: 'android.intent.action.SET_ALARM',
        packageName: 'com.google.android.deskclock',
        extras: {
          'android.intent.extra.alarm.HOUR': clock.hour,
          'android.intent.extra.alarm.MINUTES': clock.minute,
          'android.intent.extra.alarm.MESSAGE': label,
          'android.intent.extra.alarm.SKIP_UI': false,
          ...(repeatDays.length ? { 'android.intent.extra.alarm.DAYS': repeatDays } : {})
        }
      };
      const kotlinSnippet = [
        `val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {`,
        `  putExtra(AlarmClock.EXTRA_HOUR, ${clock.hour})`,
        `  putExtra(AlarmClock.EXTRA_MINUTES, ${clock.minute})`,
        `  putExtra(AlarmClock.EXTRA_MESSAGE, "${label.replace(/"/g, '\\"')}")`,
        `}`,
        `startActivity(intent)`
      ].join('\n');
      return {
        commandId,
        toolName: 'set_alarm',
        status: 'pending_confirmation',
        riskLevel: 'low',
        actionTitle: isArabic ? `ضبط منبه الساعة ${clock.formatted}` : `Set Alarm for ${clock.formatted}`,
        actionSummary: reason || (isArabic
          ? `إعداد منبه جديد الساعة ${clock.formatted} بعنوان "${label}".`
          : `Create alarm at ${clock.formatted} labeled "${label}".`),
        targetSummary: `${clock.formatted} · ${label}`,
        params: { time: clock.formatted, label, repeat_days: repeatDays },
        androidIntent,
        kotlinSnippet,
        jsonPayload: JSON.stringify({ commandId, tool: 'set_alarm', androidIntent }, null, 2)
      };
    }

    case 'change_device_setting': {
      const settingKey = normalizeSettingKey(args.setting_key);
      const spec = SETTING_ACTION_MAP[settingKey] || SETTING_ACTION_MAP.wifi;
      const value = typeof args.value === 'string' && args.value.trim()
        ? args.value.trim().slice(0, 60)
        : 'toggle';
      const settingLabel = isArabic ? spec.labelAr : spec.labelEn;
      const androidIntent = {
        action: spec.action,
        packageName: 'com.android.settings',
        extras: {
          settingKey,
          requestedValue: value
        }
      };
      const kotlinSnippet = settingKey === 'flashlight'
        ? [
            `val cameraManager = getSystemService(Context.CAMERA_SERVICE) as CameraManager`,
            `val cameraId = cameraManager.cameraIdList.first()`,
            `cameraManager.setTorchMode(cameraId, ${value === 'on' || value === 'true' ? 'true' : 'false'})`
          ].join('\n')
        : [
            `val intent = Intent("${spec.action}").apply {`,
            `  addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)`,
            `}`,
            `startActivity(intent)`
          ].join('\n');
      return {
        commandId,
        toolName: 'change_device_setting',
        status: 'pending_confirmation',
        riskLevel: spec.riskLevel,
        actionTitle: isArabic ? `تعديل ${settingLabel}` : `Update ${settingLabel}`,
        actionSummary: reason || (isArabic
          ? `تطبيق الحالة "${value}" على إعداد ${settingLabel}.`
          : `Set ${settingLabel} to "${value}".`),
        targetSummary: `${settingLabel} → ${value}`,
        params: { setting_key: settingKey, value },
        androidIntent,
        kotlinSnippet,
        jsonPayload: JSON.stringify({ commandId, tool: 'change_device_setting', androidIntent }, null, 2)
      };
    }

    case 'place_call': {
      const target = typeof args.phone_or_contact === 'string' && args.phone_or_contact.trim()
        ? args.phone_or_contact.trim().slice(0, 80)
        : '112';
      const sanitizedUriNumber = target.replace(/[^\d+*#]/g, '') || target;
      const androidIntent = {
        action: 'android.intent.action.DIAL',
        packageName: 'com.google.android.dialer',
        uri: `tel:${sanitizedUriNumber}`,
        extras: {
          contactOrNumber: target
        }
      };
      const kotlinSnippet = [
        `val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${sanitizedUriNumber}"))`,
        `startActivity(intent)`
      ].join('\n');
      return {
        commandId,
        toolName: 'place_call',
        status: 'pending_confirmation',
        riskLevel: 'high',
        actionTitle: isArabic ? `طلب اتصال هاتفي بـ ${target}` : `Dial ${target}`,
        actionSummary: reason || (isArabic
          ? `فتح شاشة الاتصال الهاتفي مع ${target} للمتابعة.`
          : `Open Android dialer for ${target}.`),
        targetSummary: target,
        params: { target },
        androidIntent,
        kotlinSnippet,
        jsonPayload: JSON.stringify({ commandId, tool: 'place_call', androidIntent }, null, 2)
      };
    }

    default: {
      return {
        commandId,
        toolName: String(toolName || 'unknown'),
        status: 'pending_confirmation',
        riskLevel: 'medium',
        actionTitle: isArabic ? 'تنفيذ أمر هاتف مخصص' : 'Custom Phone Action',
        actionSummary: reason || (isArabic ? 'تنفيذ أمر عبر نظام أندرويد.' : 'Execute Android action.'),
        targetSummary: String(toolName || 'custom'),
        params: args,
        androidIntent: {
          action: 'android.intent.action.VIEW',
          packageName: 'com.android.settings',
          extras: args
        },
        kotlinSnippet: '// Custom Android Intent Action',
        jsonPayload: JSON.stringify({ commandId, tool: toolName, args }, null, 2)
      };
    }
  }
}

export function buildSimulationResult(command, langCode = 'ar') {
  const isArabic = langCode === 'ar';
  const target = command?.targetSummary || '';
  const pkg = command?.androidIntent?.packageName || 'android';
  return {
    executedAt: Date.now(),
    environment: 'browser_simulation',
    simulationMessage: isArabic
      ? `تمت محاكاة تنفيذ «${command?.actionTitle || 'الأمر'}» بنجاح في المتصفح (${target}). عند تحويل التطبيق إلى APK، سيتم إرسال Android Intent مباشرة إلى الحزمة ${pkg}.`
      : `Simulated "${command?.actionTitle || 'Action'}" successfully in browser (${target}). When packaged as an Android APK, the Intent below dispatches directly to ${pkg}.`,
    bridgeStatus: isArabic ? 'جاهز للربط الفعلي عبر Android Bridge (APK)' : 'Ready for Native Android APK Bridge'
  };
}

export function applyPhoneControlTaskTransition(task, actionType, langCode = 'ar') {
  if (!task || typeof task !== 'object') return task;
  const commands = Array.isArray(task.commands) ? task.commands : [];

  if (actionType === 'approve') {
    return {
      ...task,
      status: 'executing',
      commands: commands.map((cmd) => (
        cmd.status === 'pending_confirmation'
          ? { ...cmd, status: 'executing' }
          : cmd
      ))
    };
  }

  if (actionType === 'simulation_complete') {
    return {
      ...task,
      status: 'simulated_executed',
      commands: commands.map((cmd) => {
        if (cmd.status === 'executing' || cmd.status === 'pending_confirmation') {
          return {
            ...cmd,
            status: 'simulated_executed',
            simulation: buildSimulationResult(cmd, langCode)
          };
        }
        return cmd;
      })
    };
  }

  if (actionType === 'cancel') {
    return {
      ...task,
      status: 'cancelled',
      commands: commands.map((cmd) => (
        cmd.status === 'pending_confirmation' || cmd.status === 'executing'
          ? { ...cmd, status: 'cancelled' }
          : cmd
      ))
    };
  }

  if (actionType === 'emergency_stop') {
    return {
      ...task,
      status: 'stopped_emergency',
      commands: commands.map((cmd) => (
        cmd.status === 'pending_confirmation' || cmd.status === 'executing'
          ? { ...cmd, status: 'stopped_emergency' }
          : cmd
      ))
    };
  }

  return task;
}

export function isPhoneControlCommandIntent(rawText = '') {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text || text.length < 4 || text.length > 500) return false;
  if (/[؟?]$/.test(text) || /^(?:كيف|ما هو|ما هي|لماذا|اشرح|what is|how to|why|explain)\b/i.test(text)) {
    return false;
  }

  const arabicPatterns = [
    /^(?:افتح|شغ[ّ]?ل|فتح)\s+(?:تطبيق|برنامج|ال)?\s*\S+/i,
    /^(?:اضبط|ضبط|عي[ّ]?ن|حط)\s+(?:لي\s+)?(?:منبه|المنبه|مؤقت)/i,
    /^(?:أرسل|ارسل|ابعت|ابعث)\s+(?:لي\s+)?(?:رسالة|مسج)\s+(?:عبر|على|في|إلى|لـ?|الى)?/i,
    /^(?:فع[ّ]?ل|شغ[ّ]?ل|أطفئ|اطفئ|أوقف|اوقف|عط[ّ]?ل|اخفض|ارفع|عد[ّ]?ل|غي[ّ]?ر)\s+(?:وضع\s+)?(?:الواي فاي|البلوتوث|عدم الإزعاج|عدم الازعاج|وضع الطيران|الكشاف|الفلاش|السطوع|الصوت|الموقع)/i,
    /^(?:اتصل|أتصل)\s+(?:بـ?|على|مع)\s+\S+/i
  ];
  const englishPatterns = [
    /^(?:open|launch|start)\s+(?:app\s+)?[a-z0-9_ .-]{2,40}$/i,
    /^(?:set|create)\s+(?:an?\s+)?alarm\b/i,
    /^(?:send)\s+(?:a\s+)?(?:whatsapp|telegram|sms|text)?\s*message\s+to\b/i,
    /^(?:turn\s+(?:on|off)|enable|disable|toggle|set)\s+(?:wifi|wi-fi|bluetooth|do not disturb|dnd|airplane mode|flashlight|brightness|volume|location)\b/i,
    /^(?:call|dial)\s+[a-z0-9+ .-]{2,40}$/i
  ];

  return arabicPatterns.some((re) => re.test(text)) || englishPatterns.some((re) => re.test(text));
}

export function sanitizePhoneControlTask(rawTask, { forFirestore = false } = {}) {
  if (!rawTask || typeof rawTask !== 'object') return null;
  const allowedStatuses = new Set([
    'pending_confirmation',
    'executing',
    'simulated_executed',
    'cancelled',
    'stopped_emergency',
    'error'
  ]);
  let status = allowedStatuses.has(rawTask.status) ? rawTask.status : 'pending_confirmation';
  if (forFirestore && status === 'executing') {
    status = 'stopped_emergency';
  }

  const rawCommands = Array.isArray(rawTask.commands) ? rawTask.commands.slice(0, 6) : [];
  const commands = rawCommands
    .map((cmd) => {
      if (!cmd || typeof cmd !== 'object') return null;
      let cmdStatus = allowedStatuses.has(cmd.status) ? cmd.status : status;
      if (forFirestore && cmdStatus === 'executing') {
        cmdStatus = 'stopped_emergency';
      }
      return {
        commandId: typeof cmd.commandId === 'string' ? cmd.commandId.slice(0, 60) : createCommandId(),
        toolName: typeof cmd.toolName === 'string' ? cmd.toolName.slice(0, 48) : 'open_app',
        status: cmdStatus,
        riskLevel: ['low', 'medium', 'high'].includes(cmd.riskLevel) ? cmd.riskLevel : 'medium',
        actionTitle: typeof cmd.actionTitle === 'string' ? cmd.actionTitle.slice(0, 140) : '',
        actionSummary: typeof cmd.actionSummary === 'string' ? cmd.actionSummary.slice(0, 260) : '',
        targetSummary: typeof cmd.targetSummary === 'string' ? cmd.targetSummary.slice(0, 140) : '',
        params: cmd.params && typeof cmd.params === 'object' ? cmd.params : {},
        androidIntent: cmd.androidIntent && typeof cmd.androidIntent === 'object' ? cmd.androidIntent : {},
        kotlinSnippet: typeof cmd.kotlinSnippet === 'string' ? cmd.kotlinSnippet.slice(0, 1200) : '',
        jsonPayload: typeof cmd.jsonPayload === 'string' ? cmd.jsonPayload.slice(0, 2000) : '',
        ...(cmd.simulation && typeof cmd.simulation === 'object'
          ? {
              simulation: {
                executedAt: Number(cmd.simulation.executedAt) || Date.now(),
                environment: 'browser_simulation',
                simulationMessage: typeof cmd.simulation.simulationMessage === 'string'
                  ? cmd.simulation.simulationMessage.slice(0, 400)
                  : '',
                bridgeStatus: typeof cmd.simulation.bridgeStatus === 'string'
                  ? cmd.simulation.bridgeStatus.slice(0, 120)
                  : ''
              }
            }
          : {})
      };
    })
    .filter(Boolean);

  return {
    goal: typeof rawTask.goal === 'string' ? rawTask.goal.trim().slice(0, 600) : '',
    status,
    commands
  };
}
