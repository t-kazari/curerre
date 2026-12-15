"use client";

import React from "react";
import { Plus, Save } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { CertificationModalState } from "../types";

interface CertificationModalProps {
  modal: CertificationModalState;
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<CertificationModalState>>;
  onClose: () => void;
  onSave: () => void;
}

export function CertificationModal({
  modal,
  saving,
  onChange,
  onClose,
  onSave,
}: CertificationModalProps) {
  const isCreate = modal.mode === "create";

  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="md"
      title={isCreate ? "新規保有資格を追加" : "保有資格マスタを編集"}
      subtitle={
        isCreate
          ? "社員が登録できる資格項目を新規登録します。"
          : "資格名・発行機関を更新します。"
      }
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            キャンセル
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            onClick={onSave}
            leftIcon={
              isCreate ? (
                <Plus className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )
            }
          >
            {isCreate ? "追加する" : "変更を保存"}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="master-cert-name"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            資格名 <span className="text-rose-500">*</span>
          </label>
          <input
            id="master-cert-name"
            type="text"
            required
            value={modal.name}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="例: AWS Certified Solutions Architect - Associate"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-cert-issuer"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            発行機関
          </label>
          <input
            id="master-cert-issuer"
            type="text"
            value={modal.issuer}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, issuer: e.target.value }))
            }
            placeholder="例: AWS / IPA / Google Cloud"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
