"use client";

import { useEffect, useMemo, useState } from "react";
import { Table, Input, Select, Button, Pagination, Alert, Space, Typography, DatePicker, ConfigProvider } from "antd";
import { ReloadOutlined, SearchOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import zhCN from "antd/locale/zh_CN";
import dayjs, { Dayjs } from "dayjs";
import "dayjs/locale/zh-cn";

import { TagInput } from "@/components/tag-input";
import type { SearchResults } from "@/lib/search-term-processing";

dayjs.locale("zh-cn");

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const PAGE_SIZES = [20, 50, 100];

export default function SearchPage() {
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([null, null]);
  const [includeRoots, setIncludeRoots] = useState<string[]>([]);
  const [excludeRoots, setExcludeRoots] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      country: "US",
      page: String(page),
      pageSize: String(pageSize),
    });

    if (dateRange[0] && dateRange[1]) {
      params.set("from", dateRange[0].format("YYYY-MM"));
      params.set("to", dateRange[1].format("YYYY-MM"));
    }

    includeRoots.forEach((root) => params.append("include", root));
    excludeRoots.forEach((root) => params.append("exclude", root));
    return params.toString();
  }, [excludeRoots, dateRange, includeRoots, page, pageSize]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/search?${queryString}`, {
          signal: controller.signal,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error || "搜索失败");
        }

        setResult(payload);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setError(err instanceof Error ? err.message : "搜索失败");
        }
      } finally {
        setLoading(false);
      }
    }

    loadData();
    return () => controller.abort();
  }, [queryString]);

  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / pageSize));

  function resetToFirstPage(action: () => void) {
    action();
    setPage(1);
  }

  const tableColumns = [
    {
      title: "搜索词",
      dataIndex: "searchTerm",
      key: "searchTerm",
      fixed: "left" as const,
      width: 200,
    },
    ...(result?.months.map((month) => ({
      title: month,
      dataIndex: ["monthlyVolumes", month],
      key: month,
      width: 120,
      align: "right" as const,
      render: (value: number) => (value ?? 0).toLocaleString(),
    })) ?? []),
    {
      title: "合计",
      dataIndex: "total",
      key: "total",
      width: 120,
      align: "right" as const,
      render: (value: number) => value.toLocaleString(),
    },
  ];

  const tableData = [
    ...(result?.summaryRow ? [{ ...result.summaryRow, key: "summary" }] : []),
    ...(result?.rows.map((row) => ({ ...row, key: row.searchTerm })) ?? []),
  ];

  const rowClassName = (record: any) => {
    if (record.key === "summary") return "bg-[#edf1ea] font-semibold";
    return "";
  };

  return (
    <ConfigProvider locale={zhCN}>
      <div className="space-y-5">
        <section className="grid gap-4 border-b border-line pb-5 lg:grid-cols-[1.1fr_1fr_1fr_auto]">
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink">月份范围</label>
            <RangePicker
              picker="month"
              value={dateRange}
              onChange={(dates) => resetToFirstPage(() => setDateRange(dates ?? [null, null]))}
              style={{ width: "100%" }}
              placeholder={["开始月份", "结束月份"]}
            />
          </div>
          <TagInput
            label="包含词根"
            placeholder="white"
            values={includeRoots}
            onChange={(values) => resetToFirstPage(() => setIncludeRoots(values))}
          />
          <TagInput
            label="排除词根"
            placeholder="long"
            values={excludeRoots}
            onChange={(values) => resetToFirstPage(() => setExcludeRoots(values))}
          />
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink">每页条数</label>
            <Select
              value={pageSize}
              style={{ width: "100%" }}
              onChange={(value) => resetToFirstPage(() => setPageSize(value))}
              options={PAGE_SIZES.map((size) => ({ label: size, value: size }))}
            />
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Title level={4} style={{ margin: 0 }}>搜索词月度检索</Title>
              <Text type="secondary">
                {result ? `共 ${result.total} 个搜索词` : "等待数据加载"}
              </Text>
            </div>
            <Button
              type="default"
              onClick={() => setPage(1)}
              loading={loading}
              icon={loading ? <ReloadOutlined spin /> : <SearchOutlined />}
            >
              查询
            </Button>
          </div>

          {error ? (
            <Alert
              message={error}
              type="error"
              showIcon
            />
          ) : null}

          <Table
            columns={tableColumns}
            dataSource={tableData}
            loading={loading}
            pagination={false}
            rowClassName={rowClassName}
            scroll={{ x: "max-content" }}
            locale={{
              emptyText: "暂无匹配数据",
            }}
          />

          <div className="flex items-center justify-between gap-3">
            <Text type="secondary">
              第 {page} / {pageCount} 页
            </Text>
            <Space>
              <Button
                icon={<LeftOutlined />}
                disabled={page <= 1 || loading}
                onClick={() => setPage((v) => Math.max(1, v - 1))}
              >
                上一页
              </Button>
              <Button
                disabled={page >= pageCount || loading}
                onClick={() => setPage((v) => Math.min(pageCount, v + 1))}
              >
                下一页
                <RightOutlined />
              </Button>
            </Space>
          </div>
        </section>
      </div>
    </ConfigProvider>
  );
}
