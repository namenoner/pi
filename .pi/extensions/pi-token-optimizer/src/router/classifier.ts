import type { Decision } from "./rules.ts";

// Ordering is intentional: a summary of SSH commands is still protected.
export function classify(prompt: string, hasImages = false): Decision {
  if (/powershell|pwsh|\.ps[md]?1\b|\b(?:ssh|sshd|scp|sftp|authorized_keys|ssh-keygen)\b|安全敏感|凭据|提权|渗透|漏洞|恶意|防火墙|证书私钥|密钥|\b(?:exploit|payload|credential|privilege|pentest|malware|firewall|private.key)\b/i.test(prompt)) {
    return { kind: "protected", reason: "PowerShell / SSH / security-sensitive" };
  }
  if (hasImages) return { kind: "unknown", reason: "Attachments require manual model choice" };
  if (/架构|跨模块|复杂|重构|并发|死锁|迁移|分布式|\b(?:architect\w*|refactor\w*|concurren\w*|deadlock|distributed|migration)\b/i.test(prompt)) {
    return { kind: "complex", reason: "Complex development" };
  }
  if (/代码|单元测试|测试用例|修复|调试|实现|编写测试|\b(?:code|test\w*|debug\w*|implement\w*|bug|function)\b/i.test(prompt)) {
    return { kind: "standard", reason: "Code analysis / implementation / tests" };
  }
  if (/摘要|总结|概括|日志|翻译|格式化|提取要点|\b(?:summari[sz]\w*|logs?|translate|format)\b/i.test(prompt)) {
    return { kind: "simple", reason: "Summary / logs / simple text task" };
  }
  return { kind: "unknown", reason: "Unrecognized task: keep current model" };
}
