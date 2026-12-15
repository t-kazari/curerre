"use client";

import React from "react";
import {
  Edit3,
  KeyRound,
  UserX,
  UserCheck,
  Award,
  Cpu,
  Users as UsersIcon,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, RoleBadge } from "@/components/ui";
import type { AdminUserItem } from "@/lib/api";

interface UserTableProps {
  users: AdminUserItem[];
  currentUserId?: number;
  onEdit: (user: AdminUserItem) => void;
  onResetPassword: (user: AdminUserItem) => void;
  onDeactivate: (user: AdminUserItem) => void;
  onReactivate: (user: AdminUserItem) => void;
  onResetFilters: () => void;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "未ログイン";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
  } catch {
    return iso;
  }
}

export function UserTable({
  users,
  currentUserId,
  onEdit,
  onResetPassword,
  onDeactivate,
  onReactivate,
  onResetFilters,
}: UserTableProps) {
  if (users.length === 0) {
    return (
      <EmptyState
        icon={<UsersIcon className="w-5 h-5" />}
        title="条件に一致する社員アカウントがありません"
        description="検索キーワードやロール・部署フィルタを変更するか、新規社員を登録してください。"
        action={
          <Button variant="secondary" size="sm" onClick={onResetFilters}>
            フィルタをリセット
          </Button>
        }
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border-subtle bg-canvas-subtle/80 text-[11px] font-bold text-fg-secondary uppercase tracking-wider">
              <th className="py-3 px-4">氏名 / ヨミガナ / メール</th>
              <th className="py-3 px-3">部署</th>
              <th className="py-3 px-3">ロール</th>
              <th className="py-3 px-3 text-center">メンター</th>
              <th className="py-3 px-3">状態</th>
              <th
                className="py-3 px-3 text-right"
                title="Antigravity / Claude Code 等の AI 連携 (MCP) で発行中の有効なAPIトークン（PAT）数"
              >
                <span className="inline-flex items-center justify-end gap-1">
                  <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                  <span>AI連携キー</span>
                </span>
              </th>
              <th className="py-3 px-3 text-right">参画数</th>
              <th className="py-3 px-3">最終ログイン</th>
              <th className="py-3 px-4 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-xs sm:text-sm">
            {users.map((user) => {
              const isSelf = currentUserId === user.id;
              return (
                <tr
                  key={user.id}
                  className={`transition-colors hover:bg-canvas-subtle/60 ${
                    !user.is_active ? "opacity-75 bg-canvas-subtle/30" : ""
                  }`}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-foreground">
                          <span className="truncate">{user.name}</span>
                          {isSelf && (
                            <Badge variant="info" size="sm">
                              自分
                            </Badge>
                          )}
                        </div>
                        {user.name_kana && (
                          <div className="text-[11px] text-fg-muted truncate">
                            {user.name_kana}
                          </div>
                        )}
                        <div className="text-xs text-fg-secondary truncate">
                          {user.email}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3 text-xs text-fg-secondary whitespace-nowrap">
                    {user.department || <span className="text-fg-muted">未設定</span>}
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <RoleBadge role={user.role} />
                  </td>

                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    {user.is_mentor ? (
                      <Badge variant="purple" size="sm">
                        <Award className="w-3 h-3" />
                        メンター
                      </Badge>
                    ) : (
                      <span className="text-xs text-fg-muted">-</span>
                    )}
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    {user.is_active ? (
                      <Badge variant="success" size="sm" dot>
                        有効
                      </Badge>
                    ) : (
                      <Badge variant="danger" size="sm" dot>
                        無効化済み
                      </Badge>
                    )}
                  </td>

                  <td
                    className="py-3 px-3 text-right whitespace-nowrap"
                    title="Antigravity / Claude Code 等の AI 連携 (MCP) で発行中の有効なAPIトークン（PAT）数"
                  >
                    {user.active_pat_count > 0 ? (
                      <Badge variant="info" size="sm">
                        <Cpu className="w-3 h-3" />
                        <span className="font-mono tabular-nums">{user.active_pat_count}本</span>
                      </Badge>
                    ) : (
                      <span className="text-xs text-fg-muted font-mono tabular-nums">0本</span>
                    )}
                  </td>

                  <td className="py-3 px-3 text-right font-mono text-xs text-foreground tabular-nums">
                    {user.active_assignment_count}
                  </td>

                  <td className="py-3 px-3 text-xs text-fg-secondary whitespace-nowrap tabular-nums">
                    <div>{formatDateTime(user.last_login_at)}</div>
                    <div className="text-[11px] text-fg-muted">
                      ログイン {user.login_count} 回
                    </div>
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onEdit(user)}
                        leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        編集
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onResetPassword(user)}
                        leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                        title="一時パスワード再発行"
                      >
                        PW再発行
                      </Button>

                      {user.is_active ? (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => onDeactivate(user)}
                          leftIcon={<UserX className="w-3.5 h-3.5" />}
                          title={
                            isSelf
                              ? "自分自身のアカウントは無効化できません"
                              : "退職・アカウント無効化"
                          }
                        >
                          無効化
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => onReactivate(user)}
                          leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                        >
                          再有効化
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
