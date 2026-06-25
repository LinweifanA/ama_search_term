"use client";

import Link from "next/link";
import { Layout, Menu } from "antd";
import { DatabaseOutlined, SearchOutlined, UploadOutlined } from "@ant-design/icons";
import { usePathname } from "next/navigation";

const { Header } = Layout;

export function AppHeader() {
  const pathname = usePathname();

  return (
    <Header style={{ background: "#fff", padding: 0, borderBottom: "1px solid #f0f0f0" }}>
      <div className="mx-auto max-w-7xl flex items-center justify-between px-5" style={{ height: 64 }}>
        <Link href="/" className="flex items-center gap-2 font-semibold text-lg">
          <DatabaseOutlined style={{ fontSize: 20, color: "#1890ff" }} />
          Amazon Search Terms
        </Link>
        <Menu
          theme="light"
          mode="horizontal"
          selectedKeys={[pathname]}
          style={{ minWidth: 200, border: "none" }}
          items={[
            {
              key: "/",
              icon: <SearchOutlined />,
              label: <Link href="/">搜索</Link>,
            },
            {
              key: "/upload",
              icon: <UploadOutlined />,
              label: <Link href="/upload">上传</Link>,
            },
          ]}
        />
      </div>
    </Header>
  );
}
