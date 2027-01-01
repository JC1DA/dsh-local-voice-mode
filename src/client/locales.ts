/** Bilingual locale dictionaries for the voice mode composer control. */
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'

/** Locale namespace for voice mode. */
export const NS = 'voice-mode'

/** English dictionary. */
export const en = {
  'start': 'Dictate',
  'stop': 'Stop',
  'cancel': 'Cancel',
  'retry': 'Retry',
  'language': 'Language',
  'autoSend': 'Auto send',
  'voiceSettings': 'Voice settings',
  'autoSendOn': 'Auto send on',
  'searchLanguages': 'Search languages',
  'noLanguages': 'No languages found',
  'back': 'Back',
  'preparing': 'Preparing speech model…',
  'transcribing': 'Transcribing…',
  'recording': 'Recording {seconds} s',
  'empty': 'No speech was recognized',
  'error': 'Transcription failed',
  'permission': 'Microphone access was denied',
  'unavailable': 'Microphone is unavailable',
  'deviceMissing': 'Microphone device was not found',
  'interrupted': 'Recording was interrupted',
  'sendFailed': 'Dictation stopped. Check the unsent draft.',
  'stale': 'The draft changed while recording',
  'checking': 'Checking…',
  'downloading': 'Downloading {resource}…',
  'verifying': 'Verifying…',
  'loading': 'Loading…',
  'ready': 'Ready',
  'failed': 'Failed',
  'cancelled': 'Cancelled',
  'unprepared': 'Not prepared',
  'prepare': 'Prepare',
  'cancelPreparation': 'Cancel preparation',
  'seconds': '{seconds} s',
  'level': 'Level',
  'settingsUnavailable': 'Settings are unavailable',
  'invalidSelection': 'Invalid selection',
  'invalidAudio': 'Audio is invalid',
  'transcriptionFailed': 'Transcription failed',
  'cancelledRecording': 'Recording was cancelled',
  'downloadFailed': 'Download failed',
  'progress': '{completedBytes} / {totalBytes} bytes',
  'resource': 'Resource',
  'message': 'Message',
  'openSettings': 'Open settings',
  'title': 'DSH local voice mode',
  'description': 'Local speech recognition with TinyASR',
} as const

/** Locale key union for voice mode. */
export type VoiceModeKey = keyof typeof en

/** Client locale namespace map for voice mode. */
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'voice-mode': VoiceModeKey
  }
}

/** Chinese dictionary. */
export const zh = {
  'start': '听写',
  'stop': '停止',
  'cancel': '取消',
  'retry': '重试',
  'language': '语言',
  'autoSend': '自动发送',
  'voiceSettings': '语音设置',
  'autoSendOn': '已开启自动发送',
  'searchLanguages': '搜索语言',
  'noLanguages': '未找到语言',
  'back': '返回',
  'preparing': '正在准备语音模型…',
  'transcribing': '正在转写…',
  'recording': '正在录音 {seconds} 秒',
  'empty': '未识别到语音',
  'error': '转写失败',
  'permission': '麦克风权限被拒绝',
  'unavailable': '麦克风不可用',
  'deviceMissing': '未找到麦克风设备',
  'interrupted': '录音被中断',
  'sendFailed': '听写已停止。请检查未发送的草稿。',
  'stale': '录音期间草稿已更改',
  'checking': '检查中…',
  'downloading': '正在下载 {resource}…',
  'verifying': '验证中…',
  'loading': '加载中…',
  'ready': '已就绪',
  'failed': '失败',
  'cancelled': '已取消',
  'unprepared': '未准备',
  'prepare': '准备',
  'cancelPreparation': '取消准备',
  'seconds': '{seconds} 秒',
  'level': '音量',
  'settingsUnavailable': '设置不可用',
  'invalidSelection': '选择无效',
  'invalidAudio': '音频无效',
  'transcriptionFailed': '转写失败',
  'cancelledRecording': '录音已取消',
  'downloadFailed': '下载失败',
  'progress': '{completedBytes} / {totalBytes} 字节',
  'resource': '资源',
  'message': '消息',
  'openSettings': '打开设置',
  'title': 'DSH 本地语音模式',
  'description': '使用 TinyASR 的本地语音识别',
} satisfies Record<keyof typeof en, string>
