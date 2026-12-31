# Privacy Policy / 隐私政策

Last Updated: December 31, 2026

We respect your privacy and are committed to protecting your personal information across our website (`https://www.gin-vue-admin.com`), plugin marketplace (`https://plugin.gin-vue-admin.com`), and the **GVA Harness** desktop application.

---

## 1. Website & Marketplace Information

When you browse our website, purchase a commercial license, or register an account on the GVA Plugin Marketplace, we may collect:

- Name / account username
- Email address
- Billing and order information (processed by third-party payment providers; we do not store credit card numbers)
- License and authorization records

We use this information solely to process orders, deliver commercial licenses, provide technical support, and maintain service security.

---

## 2. GVA Harness Desktop Application

**GVA Harness** is a local-first desktop AI workbench for `gin-vue-admin`.

- **Local Credential Storage**: Your GVA backend credentials (JWT / API Token), LLM API keys, custom request headers, and optional Plugin Marketplace session token are encrypted locally on your device using your operating system's secure keystore (**Windows DPAPI** / **macOS Keychain**). Credentials are never uploaded to our servers and are never injected into LLM prompts.
- **Direct Connections You Configure**: GVA Harness connects directly to the GVA backend URL, LLM model provider APIs, and local/remote MCP servers that **you explicitly configure**. Any queries or payloads sent to third-party LLM providers or external MCP endpoints are governed by the privacy policies of those respective providers.
- **Local Workspace & Files**: Files you import or generate inside GVA Harness workspaces (such as Excel spreadsheets, CSVs, and Markdown reports) remain stored locally on your machine unless you explicitly choose to upload or send them to a configured GVA backend or external tool.
- **Optional Plugin Marketplace & Hosted MCP Services**: Signing in to the GVA Plugin Marketplace (`plugin.gin-vue-admin.com`) is optional. When signed in and installing skills, capability packs, or hosted MCP tools, GVA Harness communicates with `plugin.gin-vue-admin.com` and `mcp.gin-vue-admin.com` using your session token or MCP Access Key solely to fulfill your requests.
- **Diagnostics & Logs**: Diagnostic logs are stored locally on your device for troubleshooting, rotated automatically (7-day retention), and automatically redacted to strip sensitive tokens, JWTs, API keys, and passwords. GVA Harness does not silently upload diagnostic logs or private business data.
- **No Unsolicited Tracking**: GVA Harness does not sell your personal data, does not include third-party advertising SDKs, and does not perform covert background telemetry.

---

## 3. Data Security & Retention

We implement industry-standard safeguards including HTTPS transport enforcement for remote endpoints, OS-level credential encryption, and automatic sensitive-field redaction in local logs. You may clear saved credentials, disconnect accounts, or uninstall GVA Harness at any time to remove locally stored data.

---

## 4. 隐私政策简要说明（中文）

我们尊重并保护您在使用 gin-vue-admin 官网、插件市场以及 **GVA Harness 桌面客户端** 过程中的个人信息与数据安全：

1. **凭据本地加密保存**：您在 GVA Harness 中配置的 GVA 后台登录态、大模型 API Key、自定义请求头及可选插件市场登录态，均通过操作系统安全存储（Windows DPAPI / macOS 钥匙串）加密保存在本机，不会上传至官网服务器，也不会暴露给大模型上下文。
2. **仅连接您主动配置的服务**：客户端仅向您本人填写的 GVA 后台地址、大模型服务商接口以及您主动启用的本地/在线 MCP 工具发起请求；您主动选择的第三方模型或外部数据源遵循对应服务商的隐私条款。
3. **本地文件自主可控**：工作区中的表格、文档与报告仅保存在本机磁盘，除非您主动触发上传或经人工审批确认，否则不会对外发送。
4. **日志脱敏且不静默回传**：本地诊断日志保留 7 天并自动对 Token、JWT、API Key、密码等敏感字段脱敏，不会未经允许自动上传。
5. **账号与授权信息**：在官网或插件市场购买商业授权、使用在线技能与托管 MCP 服务时，我们仅收集完成订单交付、授权核验与售后支持所必需的账号与订单信息，不存储银行卡或支付密码，不向第三方出售用户数据。

---

## 5. Contact / 联系方式

If you have any questions about this Privacy Policy or wish to request data deletion, please contact:

- **Email**: business@gin-vue-admin.com
- **Website**: https://www.gin-vue-admin.com

