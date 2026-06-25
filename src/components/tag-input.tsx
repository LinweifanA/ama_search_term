"use client";

import { useState, KeyboardEvent } from "react";
import { Input, Tag, Button } from "antd";
import { PlusOutlined } from "@ant-design/icons";

type TagInputProps = {
  label: string;
  values: string[];
  placeholder: string;
  onChange: (values: string[]) => void;
};

export function TagInput({ label, values, placeholder, onChange }: TagInputProps) {
  const [draft, setDraft] = useState("");

  function addValue() {
    const value = draft.trim();

    if (!value || values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }

    onChange([...values, value]);
    setDraft("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addValue();
    }
  }

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-ink">{label}</label>
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <Button type="default" icon={<PlusOutlined />} onClick={addValue}>
          添加
        </Button>
      </div>
      {values.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {values.map((value) => (
            <Tag
              key={value}
              closable
              onClose={() => onChange(values.filter((item) => item !== value))}
            >
              {value}
            </Tag>
          ))}
        </div>
      ) : null}
    </div>
  );
}
