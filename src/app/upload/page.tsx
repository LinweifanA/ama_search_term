"use client";

import { useState } from "react";
import { Upload, Button, Alert, Card, Typography, Descriptions, Space } from "antd";
import { UploadOutlined, CheckCircleOutlined, CloseCircleOutlined } from "@ant-design/icons";
import type { UploadProps } from "antd";

const { Title, Text } = Typography;

type UploadResult = {
  readTerms: number;
  insertedTerms: number;
  skippedTerms: number;
  insertedMonthlyRows: number;
  failedReason: string | null;
};

export default function UploadPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState("");

  const uploadProps: UploadProps = {
    name: "file",
    accept: ".json,application/json",
    showUploadList: false,
    beforeUpload: async (file) => {
      setLoading(true);
      setResult(null);
      setError("");

      const formData = new FormData();
      formData.append("file", file);

      try {
        const response = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.failedReason || payload.error || "上传失败");
        }

        setResult(payload);
      } catch (err) {
        setError(err instanceof Error ? err.message : "上传失败");
      } finally {
        setLoading(false);
      }

      return false;
    },
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Title level={4} style={{ margin: 0 }}>上传搜索词 JSON</Title>
        <Text type="secondary">
          文件会按周聚合到月份，并写入 Supabase 月度明细表。
        </Text>
      </div>

      <Card>
        <Upload.Dragger {...uploadProps} disabled={loading}>
          <p className="ant-upload-drag-icon">
            <UploadOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽 JSON 文件到此区域上传</p>
          <p className="ant-upload-hint">支持 .json 格式文件</p>
        </Upload.Dragger>
      </Card>

      {error ? (
        <Alert
          message={error}
          type="error"
          showIcon
          icon={<CloseCircleOutlined />}
        />
      ) : null}

      {result ? (
        <Card title={
          <Space>
            <CheckCircleOutlined style={{ color: "#52c41a" }} />
            导入完成
          </Space>
        }>
          <Descriptions column={{ xs: 1, sm: 2 }} bordered>
            <Descriptions.Item label="读取词数">
              {result.readTerms.toLocaleString()}
            </Descriptions.Item>
            <Descriptions.Item label="成功入库词数">
              {result.insertedTerms.toLocaleString()}
            </Descriptions.Item>
            <Descriptions.Item label="跳过重复词数">
              {result.skippedTerms.toLocaleString()}
            </Descriptions.Item>
            <Descriptions.Item label="插入月份行数">
              {result.insertedMonthlyRows.toLocaleString()}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      ) : null}
    </div>
  );
}
