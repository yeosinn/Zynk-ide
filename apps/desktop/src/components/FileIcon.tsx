import {
  Braces,
  Database,
  File,
  FileCode2,
  FileImage,
  FileText,
  Folder,
  FolderCog,
  FolderGit2,
  FolderOpen,
  Globe,
  KeyRound,
  Package,
  Settings2,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useZynkStore } from '../core/store';

interface FileIconProps {
  name: string;
  isDir?: boolean;
  expanded?: boolean;
  className?: string;
}

interface IconSpec {
  badge?: string;
  color: string;
  kind?: 'icon' | 'badge';
  icon?: typeof File;
}

function getFileSpec(filename: string): IconSpec {
  const lower = filename.toLowerCase();

  // Exact filenames
  if (lower === 'package.json' || lower === 'package-lock.json') {
    return { kind: 'icon', icon: Package, color: '#ef4444' };
  }
  if (lower === 'tsconfig.json' || lower.endsWith('tsconfig.json')) {
    return { kind: 'badge', badge: 'TS', color: '#38bdf8' };
  }
  if (lower === 'cargo.toml' || lower === 'cargo.lock') {
    return { kind: 'icon', icon: Settings2, color: '#f97316' };
  }
  if (lower === 'dockerfile' || lower.startsWith('docker-compose')) {
    return { kind: 'badge', badge: 'DK', color: '#0ea5e9' };
  }
  if (lower === 'skill.md' || lower === 'agents.md') {
    return { kind: 'icon', icon: Sparkles, color: '#a78bfa' };
  }
  if (lower === 'zynk-extension.json' || lower === 'mcp.json') {
    return { kind: 'icon', icon: Settings2, color: '#818cf8' };
  }
  if (lower.startsWith('.env')) {
    return { kind: 'icon', icon: KeyRound, color: '#eab308' };
  }
  if (lower === '.gitignore' || lower === '.dockerignore') {
    return { kind: 'badge', badge: 'GIT', color: '#f97316' };
  }

  const ext = lower.split('.').pop() ?? '';
  switch (ext) {
    case 'ts':
      return { kind: 'badge', badge: 'TS', color: '#3b82f6' };
    case 'tsx':
      return { kind: 'badge', badge: 'TX', color: '#38bdf8' };
    case 'js':
    case 'mjs':
    case 'cjs':
      return { kind: 'badge', badge: 'JS', color: '#facc15' };
    case 'jsx':
      return { kind: 'badge', badge: 'JX', color: '#fbbf24' };
    case 'rs':
      return { kind: 'badge', badge: 'RS', color: '#fb923c' };
    case 'py':
      return { kind: 'badge', badge: 'PY', color: '#38bdf8' };
    case 'go':
      return { kind: 'badge', badge: 'GO', color: '#22d3ee' };
    case 'json':
    case 'code-snippets':
      return { kind: 'icon', icon: Braces, color: '#fbbf24' };
    case 'md':
    case 'mdx':
      return { kind: 'icon', icon: FileText, color: '#60a5fa' };
    case 'html':
      return { kind: 'badge', badge: '<>', color: '#f97316' };
    case 'css':
    case 'scss':
      return { kind: 'badge', badge: '#', color: '#38bdf8' };
    case 'sql':
    case 'db':
    case 'sqlite':
      return { kind: 'icon', icon: Database, color: '#c084fc' };
    case 'http':
      return { kind: 'icon', icon: Globe, color: '#34d399' };
    case 'sh':
    case 'ps1':
    case 'bat':
      return { kind: 'icon', icon: Terminal, color: '#4ade80' };
    case 'yml':
    case 'yaml':
    case 'toml':
      return { kind: 'icon', icon: Settings2, color: '#f472b6' };
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'svg':
    case 'webp':
    case 'ico':
      return { kind: 'icon', icon: FileImage, color: '#34d399' };
    default:
      return { kind: 'icon', icon: FileCode2, color: '#9ca3af' };
  }
}

export function FileIcon({ name, isDir = false, expanded = false, className = 'h-3.5 w-3.5' }: FileIconProps) {
  const iconStyle = useZynkStore((s) => s.iconStyle);
  const mono = iconStyle === 'mono';

  if (isDir) {
    const lower = name.toLowerCase();
    let dirColor = '#818cf8';
    let DirIcon = expanded ? FolderOpen : Folder;

    if (lower === '.git') {
      dirColor = '#f97316';
      DirIcon = FolderGit2;
    } else if (lower === '.zynk' || lower === '.vscode' || lower === '.agents') {
      dirColor = '#a78bfa';
      DirIcon = FolderCog;
    } else if (lower === 'src' || lower === 'core') {
      dirColor = '#38bdf8';
    } else if (lower === 'components' || lower === 'features') {
      dirColor = '#34d399';
    } else if (lower === 'node_modules' || lower === 'target' || lower === 'dist') {
      dirColor = '#6b7280';
    }

    return (
      <DirIcon
        className={`shrink-0 ${className}`}
        strokeWidth={1.6}
        style={{ color: mono ? 'var(--text-muted)' : dirColor }}
      />
    );
  }

  const spec = getFileSpec(name);
  if (spec.kind === 'badge' && spec.badge && !mono) {
    return (
      <span
        className="inline-flex h-3.5 min-w-[15px] shrink-0 items-center justify-center rounded-[3px] px-0.5 font-mono text-[8px] font-bold leading-none tracking-tighter"
        style={{
          color: spec.color,
          backgroundColor: `${spec.color}1c`,
        }}
      >
        {spec.badge}
      </span>
    );
  }

  const IconComp = spec.icon ?? File;
  return (
    <IconComp
      className={`shrink-0 ${className}`}
      strokeWidth={1.6}
      style={{ color: mono ? 'var(--text-muted)' : spec.color }}
    />
  );
}
