/**
 * Default configuration, Material Design 3 tag palette, starter #keyword rules,
 * and canonical web app mappings for TabDock.
 */

export const STORAGE_KEYS = {
  RULES: 'b007_keyword_rules_v1',
  MANUAL_TAGS: 'b007_manual_url_tags_v1',
  MANUAL_TAB_TAGS: 'b007_manual_tab_tags_v1',
  APP_ALIASES: 'b007_app_aliases_v1',
  WINDOW_NAMES: 'b007_window_names_v1',
  SETTINGS: 'b007_settings_v1',
  ACTIVITY_MAP: 'b007_tab_activity_v1',
};

export const THEME_DEFINITIONS = [
  { id: 'system', label: 'System (Auto)', group: 'Material 3', scheme: 'auto', swatches: ['#ffffff', '#1e1f20', '#0b57d0'] },
  { id: 'light', label: 'Material 3 Light', group: 'Material 3', scheme: 'light', swatches: ['#ffffff', '#f0f4f9', '#0b57d0'] },
  { id: 'dark', label: 'Material 3 Dark', group: 'Material 3', scheme: 'dark', swatches: ['#131314', '#1e1f20', '#a8c7fa'] },
  { id: 'vscode-dark', label: 'VS Code Dark Modern', group: 'VS Code', scheme: 'dark', swatches: ['#1f1f1f', '#181818', '#0078d4'] },
  { id: 'vscode-light', label: 'VS Code Light Modern', group: 'VS Code', scheme: 'light', swatches: ['#ffffff', '#f8f8f8', '#005fb8'] },
  { id: 'vscode-onedark', label: 'One Dark Pro', group: 'VS Code', scheme: 'dark', swatches: ['#282c34', '#21252b', '#61afef'] },
  { id: 'vscode-tokyo-night', label: 'Tokyo Night', group: 'VS Code', scheme: 'dark', swatches: ['#1a1b26', '#16161e', '#7aa2f7'] },
  { id: 'vscode-dracula', label: 'Dracula', group: 'VS Code', scheme: 'dark', swatches: ['#282a36', '#21222c', '#bd93f9'] },
  { id: 'vscode-monokai', label: 'Monokai', group: 'VS Code', scheme: 'dark', swatches: ['#272822', '#1e1f1c', '#a6e22e'] },
  { id: 'vscode-github-dark', label: 'GitHub Dark', group: 'VS Code', scheme: 'dark', swatches: ['#0d1117', '#161b22', '#58a6ff'] },
  { id: 'vscode-nord', label: 'Nord', group: 'VS Code', scheme: 'dark', swatches: ['#2e3440', '#242933', '#88c0d0'] },
  { id: 'vscode-solarized-dark', label: 'Solarized Dark', group: 'VS Code', scheme: 'dark', swatches: ['#002b36', '#073642', '#268bd2'] },
  { id: 'vscode-solarized-light', label: 'Solarized Light', group: 'VS Code', scheme: 'light', swatches: ['#fdf6e3', '#eee8d5', '#268bd2'] },
];

export const VALID_THEMES = new Set(THEME_DEFINITIONS.map((t) => t.id));
export const THEME_SCHEME_MAP = Object.fromEntries(THEME_DEFINITIONS.map((t) => [t.id, t.scheme]));

export const DEFAULT_SETTINGS = {
  theme: 'system', // Any ID from THEME_DEFINITIONS
  defaultView: 'apps', // 'apps' | 'tags' | 'windows' | 'tasks'
  defaultClickMode: 'popup', // 'popup' | 'window' | 'tab' | 'sidepanel'
  tagMatchMode: 'OR', // 'OR' | 'AND'
  hideExtensionTabs: true,
  confirmBulkClose: true,
};

export const TAG_COLORS = [
  { id: 'blue', label: 'Google Blue' },
  { id: 'rose', label: 'Coral Red' },
  { id: 'amber', label: 'Amber Gold' },
  { id: 'emerald', label: 'Emerald Green' },
  { id: 'violet', label: 'Iris Violet' },
  { id: 'teal', label: 'Cyan Teal' },
  { id: 'indigo', label: 'Deep Indigo' },
  { id: 'slate', label: 'Neutral Slate' },
];

export const DEFAULT_RULES = [
  {
    id: 'rule-youtube',
    tag: '#YouTube',
    keywords: ['youtube.com', 'youtu.be', 'youtube'],
    scope: 'all', // 'all' | 'url' | 'title'
    color: 'rose',
    enabled: true,
  },
  {
    id: 'rule-amazon',
    tag: '#Amazon',
    keywords: ['amazon.', 'amzn.to', 'amazon'],
    scope: 'all',
    color: 'amber',
    enabled: true,
  },
  {
    id: 'rule-shopping',
    tag: '#Shopping',
    keywords: ['amazon.', 'flipkart.', 'ebay.', 'walmart.', 'cart', 'checkout', 'myntra.'],
    scope: 'all',
    color: 'teal',
    enabled: true,
  },
  {
    id: 'rule-dev',
    tag: '#Dev',
    keywords: ['github.com', 'gitlab.com', 'stackoverflow.com', 'localhost', '127.0.0.1', 'npmjs.com', 'developer.mozilla.org'],
    scope: 'all',
    color: 'indigo',
    enabled: true,
  },
  {
    id: 'rule-ai',
    tag: '#AI',
    keywords: ['chatgpt.com', 'claude.ai', 'gemini.google.com', 'perplexity.ai', 'aistudio.google.com', 'huggingface.co'],
    scope: 'all',
    color: 'violet',
    enabled: true,
  },
  {
    id: 'rule-docs',
    tag: '#Docs',
    keywords: ['docs.google.com', 'notion.so', 'confluence', 'sheets.google.com', 'slides.google.com', 'drive.google.com'],
    scope: 'all',
    color: 'blue',
    enabled: true,
  },
  {
    id: 'rule-social',
    tag: '#Social',
    keywords: ['x.com', 'twitter.com', 'reddit.com', 'linkedin.com', 'instagram.com'],
    scope: 'all',
    color: 'emerald',
    enabled: true,
  },
];

/**
 * Ordered list of domain matching rules to normalize multi-window tabs into clean App names.
 * Exact host/suffix matches appear before general brand patterns (e.g., AWS before Amazon).
 */
export const BUILT_IN_APP_PATTERNS = [
  { match: 'aws.amazon.com', app: 'AWS' },
  { match: 'console.aws.amazon.com', app: 'AWS' },
  { match: 'music.youtube.com', app: 'YouTube Music' },
  { match: 'studio.youtube.com', app: 'YouTube Studio' },
  { match: 'youtube.com', app: 'YouTube' },
  { match: 'youtu.be', app: 'YouTube' },
  { match: 'mail.google.com', app: 'Gmail' },
  { match: 'docs.google.com', app: 'Google Docs' },
  { match: 'sheets.google.com', app: 'Google Sheets' },
  { match: 'slides.google.com', app: 'Google Slides' },
  { match: 'drive.google.com', app: 'Google Drive' },
  { match: 'calendar.google.com', app: 'Google Calendar' },
  { match: 'meet.google.com', app: 'Google Meet' },
  { match: 'gemini.google.com', app: 'Gemini' },
  { match: 'aistudio.google.com', app: 'Google AI Studio' },
  { match: 'google.', app: 'Google Search', prefixDomain: true },
  { match: 'amazon.', app: 'Amazon', prefixDomain: true },
  { match: 'amzn.to', app: 'Amazon' },
  { match: 'flipkart.', app: 'Flipkart', prefixDomain: true },
  { match: 'ebay.', app: 'eBay', prefixDomain: true },
  { match: 'github.com', app: 'GitHub' },
  { match: 'gist.github.com', app: 'GitHub' },
  { match: 'gitlab.com', app: 'GitLab' },
  { match: 'stackoverflow.com', app: 'Stack Overflow' },
  { match: 'chatgpt.com', app: 'ChatGPT' },
  { match: 'openai.com', app: 'OpenAI' },
  { match: 'claude.ai', app: 'Claude' },
  { match: 'perplexity.ai', app: 'Perplexity' },
  { match: 'notion.so', app: 'Notion' },
  { match: 'notion.site', app: 'Notion' },
  { match: 'figma.com', app: 'Figma' },
  { match: 'slack.com', app: 'Slack' },
  { match: 'discord.com', app: 'Discord' },
  { match: 'teams.microsoft.com', app: 'Microsoft Teams' },
  { match: 'outlook.live.com', app: 'Outlook' },
  { match: 'outlook.office.com', app: 'Outlook' },
  { match: 'office.com', app: 'Microsoft 365' },
  { match: 'sharepoint.com', app: 'SharePoint' },
  { match: 'linkedin.com', app: 'LinkedIn' },
  { match: 'reddit.com', app: 'Reddit' },
  { match: 'x.com', app: 'X' },
  { match: 'twitter.com', app: 'X' },
  { match: 'netflix.com', app: 'Netflix' },
  { match: 'spotify.com', app: 'Spotify' },
  { match: 'twitch.tv', app: 'Twitch' },
  { match: 'wikipedia.org', app: 'Wikipedia' },
  { match: 'developer.mozilla.org', app: 'MDN Docs' },
];
