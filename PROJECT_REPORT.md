# XFile Cloud File-Sharing Platform

## Project Report

**Project:** xFile
**Project type:** Cloud-computing course project — file storage and sharing
**Report date:** 16 November 2026
**Implementation:** Next.js frontend and NestJS backend

> This report follows the chapter structure of the supplied sample, adapting its network-monitoring topics to the actual xFile file-sharing system. It describes the repository implementation, not a claim that the system is deployed as a production cloud service.

# CHAPTER 1. OVERVIEW OF THE PROJECT

## 1.1. Overview of Cloud File Sharing

### 1.1.1. Concept of Cloud File Sharing

Cloud file sharing enables users to upload a file to a service and make it available to other people through a controlled link. A typical service stores file metadata separately from file contents, authenticates owners, and checks access rules before returning a file.

xFile implements this workflow as a web application. Registered users upload and manage files, create one or more share links for a file, and select access and expiration rules. A guest can upload a smaller file and immediately receive a temporary share link. The frontend provides the user interface, while a REST API manages accounts, metadata, access checks, and file operations.

The current backend stores file contents on its local filesystem and stores metadata in PostgreSQL. Therefore, the application demonstrates a cloud-file-sharing architecture, but the current local-disk storage implementation is not itself a distributed cloud object-storage service.

### 1.1.2. Characteristics of the xFile System

- **Owner-based file management:** An authenticated user can upload files and manage links associated with files they own.
- **Multiple links per file:** A single file can be shared through separate links with different settings.
- **Configurable access:** Links can be public, private, or password-protected. The backend also supports email allowlists and team-based access checks.
- **Expiration controls:** A link can expire at a specified time or after a configured number of downloads.
- **Guest sharing:** An unauthenticated guest can upload a file up to 50 MB; the generated guest link expires after 24 hours.
- **Analytics:** The implementation records link views and successful downloads, and exposes file-level totals, unique anonymous browser identifiers, latest access time, daily counts, and recent activity.
- **No real-time streaming dashboard:** Analytics are retrieved through API requests when the Analytics page loads or its selected file/period changes. They are not a continuously streamed monitoring feed.

### 1.1.3. Application Architecture and Data Flow

xFile uses a three-part logical flow:

1. **Browser and frontend:** The Next.js application renders registration, sign-in, upload, sharing, dashboard, and analytics screens. It sends API requests through `/api/backend`.
2. **Backend API:** The NestJS service validates DTOs, authenticates users, applies ownership and link-access rules, coordinates database operations, and streams file downloads.
3. **Persistence:** PostgreSQL stores users, files, links, access rules, and analytics events. The file bytes are stored separately under the backend upload directory; the database stores a `storage_key`.

**Upload flow:** The browser sends multipart form data → the backend validates the upload limit → Multer writes a temporary file → the storage service sanitizes the name and moves it to the configured upload directory → PostgreSQL stores the file metadata and storage key → the frontend can create a share link for the uploaded file.

**Share/download flow:** A recipient opens a link → the backend loads the link and file metadata and checks status, expiration, password, and applicable access restrictions → a valid download increments the counters and records a download event → the backend streams the file from disk.

**Analytics flow:** The frontend sends an anonymous browser identifier with public-link view and download requests → the backend stores only a SHA-256 hash of that identifier with the event → an authenticated owner requests analytics → the backend aggregates events for non-deleted links belonging to the selected file → the frontend presents totals, a daily chart, and recent activity.

## 1.2. Reason for Choosing the Project

File sharing is a practical cloud-computing use case that combines web clients, APIs, databases, storage, identity, authorization, and network transfers. It offers clear end-to-end workflows that can be demonstrated and tested: upload, create a link, access the link under different rules, download, and inspect usage.

The project also provides an opportunity to study an important cloud architecture boundary: storing metadata in a relational database while storing large file objects outside that database. The current disk-based implementation makes development accessible, while exposing the changes needed for a scalable object-storage deployment.

## 1.3. Goals of the Project

The project goals are to:

1. Provide a browser-based interface for uploading, managing, and sharing files.
2. Support account registration with email verification, sign-in, profile changes, and password changes for authenticated users.
3. Allow owners to create links with different access and expiration settings.
4. Support temporary guest uploads and links.
5. Protect files through authentication, ownership checks, access rules, and safe file-path handling.
6. Record view/download activity and present analytics per file.
7. Keep file metadata and file contents in separate storage systems.
8. Provide API documentation and repeatable commands for development and testing.

## 1.4. Scope and Target Users

### 1.4.1. Scope of the Project

#### English

xFile is a browser-based file-upload and sharing application developed as a cloud-computing course project. Its scope covers the end-to-end workflow of uploading a file, managing its metadata, creating a share link, enforcing access and expiration rules through the backend, downloading the file, and reviewing recorded sharing activity.

The implemented scope includes:

- A web interface built with Next.js, React, and TypeScript, backed by a NestJS REST API.
- Account registration, email verification, sign-in, and account/profile operations exposed by the API.
- Authenticated uploads (up to 500 MB per file) and guest uploads (up to 50 MB, with a 24-hour link lifetime).
- Share-link creation and management, including public, private, password-protected, email-restricted, and team-based access options where supported by the API.
- Time- or download-count-based link expiration, file downloads, and team collaboration workflows.
- PostgreSQL metadata persistence through Prisma, with uploaded file contents stored on the backend's local filesystem configured by `UPLOAD_DIR`.
- Owner-facing analytics for link views, downloads, pseudonymous unique browser visitors, daily activity, and recent events.

The project demonstrates cloud-application concepts and a separation between file metadata and file contents, but the inspected implementation stores file contents on local disk. It is not a production deployment of distributed object storage. Production object-storage integration, redundant multi-instance deployment, continuous event streaming, and a complete operations console are outside the current scope. Notifications, the terms content, and the UI-state showcase are demonstrations rather than live backend features. Creating a link from an external URL and editing or extending an existing link are not currently supported by the backend API. Analytics visitor counts are based on anonymous browser identifiers and do not identify individual people.

#### Tiếng Việt

xFile là ứng dụng web cho phép tải lên và chia sẻ tệp, được phát triển trong khuôn khổ học phần Điện toán đám mây. Phạm vi dự án bao gồm quy trình từ tải tệp lên, quản lý metadata, tạo liên kết chia sẻ, áp dụng quy tắc truy cập và thời hạn ở backend, tải tệp xuống cho đến xem lại hoạt động chia sẻ đã ghi nhận.

Các chức năng nằm trong phạm vi triển khai:

- Giao diện web xây dựng bằng Next.js, React và TypeScript, kết nối với REST API viết bằng NestJS.
- Đăng ký tài khoản, xác minh email, đăng nhập và các thao tác tài khoản/hồ sơ được API hỗ trợ.
- Người dùng đã đăng nhập có thể tải tệp tối đa 500 MB/tệp; khách có thể tải tệp tối đa 50 MB và liên kết khách có thời hạn 24 giờ.
- Tạo và quản lý liên kết chia sẻ với các chế độ công khai, riêng tư, bảo vệ bằng mật khẩu, giới hạn theo email hoặc theo nhóm trong phạm vi API hỗ trợ.
- Thiết lập thời hạn liên kết theo thời gian hoặc số lượt tải; tải tệp và cộng tác theo nhóm.
- Lưu metadata trong PostgreSQL thông qua Prisma; nội dung tệp được lưu trên hệ thống tệp cục bộ của backend theo cấu hình `UPLOAD_DIR`.
- Trang phân tích dành cho chủ sở hữu, hiển thị lượt xem, lượt tải, số trình duyệt truy cập ẩn danh ước tính, hoạt động theo ngày và các sự kiện gần đây.

Dự án minh họa các khái niệm của ứng dụng đám mây và việc tách metadata khỏi nội dung tệp, nhưng phiên bản hiện tại lưu nội dung tệp trên ổ đĩa cục bộ; đây chưa phải dịch vụ lưu trữ đối tượng phân tán dùng cho production. Tích hợp object storage production, triển khai nhiều instance có dự phòng, truyền sự kiện liên tục và giao diện vận hành/quản trị đầy đủ nằm ngoài phạm vi hiện tại. Thông báo, nội dung điều khoản sử dụng và trang minh họa trạng thái UI hiện chỉ mang tính demo, chưa phải tính năng backend hoàn chỉnh. Backend hiện chưa hỗ trợ tạo liên kết trực tiếp từ URL bên ngoài hoặc chỉnh sửa/gia hạn liên kết đã tạo. Số khách truy cập trong analytics được ước tính từ mã định danh trình duyệt ẩn danh, không xác định danh tính từng người.

### 1.4.2. Target Users

#### English

- **Registered individual users:** Upload and organize files, create links with suitable access rules, manage sharing, and review analytics for files they own.
- **Guests without an account:** Share a small file quickly through a temporary link without completing account registration.
- **File recipients:** Open a shared link and download a file when they meet its access requirements, such as a password, email, or team restriction.
- **Team owners and members:** Collaborate by managing team membership and sharing eligible links with a team.
- **Project developers and academic evaluators:** Run the application, inspect its API and data model, and evaluate its cloud-computing concepts and end-to-end workflows. They are project stakeholders rather than ordinary production users.

#### Tiếng Việt

- **Người dùng cá nhân đã đăng ký:** Tải lên và quản lý tệp, tạo liên kết với quy tắc truy cập phù hợp, quản lý việc chia sẻ và xem thống kê của các tệp mình sở hữu.
- **Khách chưa có tài khoản:** Chia sẻ nhanh tệp dung lượng nhỏ qua liên kết tạm thời mà không cần đăng ký.
- **Người nhận tệp:** Mở liên kết được chia sẻ và tải tệp nếu đáp ứng điều kiện truy cập, chẳng hạn mật khẩu, email hoặc quyền thành viên nhóm.
- **Chủ sở hữu và thành viên nhóm:** Cộng tác bằng cách quản lý thành viên và chia sẻ các liên kết đủ điều kiện trong nhóm.
- **Nhà phát triển và giảng viên/người đánh giá học phần:** Chạy ứng dụng, kiểm tra API và mô hình dữ liệu, đánh giá các khái niệm điện toán đám mây cũng như quy trình đầu-cuối. Đây là các bên liên quan của đồ án, không phải nhóm người dùng production thông thường.

# CHAPTER 2. THEORETICAL BACKGROUND

## 2.1. Fundamental Concepts of Cloud File-Sharing Systems

### 2.1.1. Cloud Storage and File-Sharing Services

A file-sharing service usually stores two categories of data:

- **Object data:** The file's bytes, which may be large and are commonly stored in a filesystem or object-storage service.
- **Metadata:** The owner, original name, MIME type, size, storage location key, timestamps, and sharing configuration.

Separating these categories avoids putting large binary files into ordinary relational rows and allows metadata to be queried independently. In xFile, PostgreSQL stores metadata and the backend filesystem stores file bytes. Replacing local disk with shared object storage is a future step for multi-instance or geographically distributed deployment.

### 2.1.2. Authentication, Authorization, and Share Links

Authentication answers “who is making the request?” Authorization answers “is that identity allowed to perform this operation?” xFile uses JWT-based authentication for protected API operations and checks file ownership before permitting a user to create or inspect owner-specific resources.

Share links provide a separate access path for recipients. A link can be public, private, or password-protected. Email allowlists and team membership can further restrict eligible recipients. Time expiration and download-count limits bound the lifetime or use of a link. These checks are performed by the backend; the frontend is not the security boundary.

Passwords are hashed with bcrypt before storage. Auth-token records store a token hash rather than the raw token. User-submitted DTOs are validated by NestJS's global validation pipe.

### 2.1.3. Metadata Separation and Storage Safety

The database stores a `storage_key` rather than a user-supplied absolute path. The storage service sanitizes filenames, generates a unique directory identifier, resolves the storage key beneath the configured upload root, and checks that the resolved path remains within that root. Downloads are streamed from the resolved local file path.

This design reduces path traversal risk and makes database records independent of the exact root directory. It does not by itself provide remote object storage, replicated durability, or cross-machine file availability.

## 2.2. Technologies and Tools

### 2.2.1. Next.js, React, and TypeScript

The frontend uses Next.js 16 with the App Router, React 19, and TypeScript. Route-level pages compose reusable UI and screen components. A typed API helper handles requests, bearer-token attachment, error responses, downloads, and the anonymous analytics visitor identifier.

The `next.config.ts` rewrite forwards `/api/backend/:path*` to the backend URL configured by `XFILE_BACKEND_URL`, defaulting to `http://localhost:3000`. This gives the browser a same-origin API path during local development.

### 2.2.2. NestJS REST API

The backend uses NestJS 12 and separates API behavior into modules, controllers, services, DTOs, guards, and infrastructure providers. Controllers define HTTP routes; services hold business logic; guards protect authenticated routes; and DTO validation checks request data.

Swagger is configured at `/api/docs` and describes the backend API. The server reads its listening port from `PORT`, defaulting to port 3000.

### 2.2.3. PostgreSQL and Prisma ORM

PostgreSQL stores relational application data. Prisma provides the schema, generated TypeScript client, migrations, and typed database access. The principal entities include users, auth tokens, files, links, teams, link/team associations, email allowlists, and analytics events.

The file model and link model implement a one-file-to-many-links relationship: link settings can differ even when links refer to the same file. The database connection is configured outside the schema through the Prisma configuration and environment variables.

### 2.2.4. Multer and Local Filesystem Storage

Multer handles multipart uploads in the NestJS/Express request pipeline. Authenticated file uploads use the configured 500 MB per-file limit; the guest endpoint uses a 50 MB limit. The `StorageService` writes files beneath `UPLOAD_DIR`, or beneath the backend's default `uploads` directory when that setting is absent.

### 2.2.5. JWT, bcrypt, Swagger, and Vitest

- **JWT:** Carries authenticated identity between the frontend and backend.
- **bcryptjs:** Hashes user passwords and password-protected link secrets.
- **Swagger:** Publishes an interactive API description at `/api/docs`.
- **Vitest:** Runs focused unit tests for services.
- **ESLint / Oxlint:** Checks frontend and backend source code.

### 2.2.6. Frontend Technologies, Techniques, and Application

#### English

The frontend combines the following technologies and implementation techniques:

- **Next.js 16 App Router, React 19, and TypeScript:** Route files under `src/app/` define application pages, while reusable screens and UI components are organized under `src/components/`. TypeScript types describe API data and component contracts.
- **Client-side interactivity and state:** Interactive screens use React Client Components, hooks, and an application-wide React Context provider for user/session state, theme, file lists, and feedback messages. Browser storage persists selected session and appearance information between visits.
- **Typed REST API integration:** A shared API helper uses the browser `fetch` API, attaches the bearer token and anonymous analytics identifier where applicable, handles HTTP/API errors, and supports JSON requests, multipart `FormData` uploads, and blob-based downloads. The Next.js rewrite maps `/api/backend/:path*` to the backend configured by `XFILE_BACKEND_URL`, keeping browser requests on the frontend origin.
- **Interactive file-sharing UI:** The upload screen supports file selection and drag-and-drop. Forms and screens provide client-side interaction, loading/error feedback, and sharing controls. The `qrcode` package generates QR-code images for share links.
- **Analytics presentation:** The Analytics screen fetches the selected file's metrics and chosen 7-, 30-, or 90-day range from the API. Its daily bar chart is rendered with ordinary React elements and CSS; no dedicated charting library is used.
- **Styling and visual assets:** The application uses authored global and feature-specific CSS, CSS custom properties for light/dark themes, SVG assets, and the Inter/Manrope variable fonts. Tailwind CSS and its PostCSS plugin are present in the dependency/configuration setup, but the inspected UI styling is primarily implemented in CSS rather than Tailwind utility classes.

The frontend is a presentation and interaction layer, not the security authority: the backend is responsible for authenticating requests and enforcing file ownership, link permissions, and expiration rules.

#### Tiếng Việt

Frontend kết hợp các công nghệ và kỹ thuật triển khai sau:

- **Next.js 16 App Router, React 19 và TypeScript:** Các tệp route trong `src/app/` định nghĩa trang; các màn hình và thành phần giao diện dùng lại được tổ chức trong `src/components/`. TypeScript mô tả kiểu dữ liệu API và hợp đồng giữa các component.
- **Tương tác và quản lý trạng thái phía client:** Các màn hình có tương tác sử dụng React Client Components, hooks và React Context dùng chung toàn ứng dụng để quản lý trạng thái người dùng/phiên đăng nhập, giao diện sáng/tối, danh sách tệp và thông báo phản hồi. Một số thông tin phiên và giao diện được lưu trong bộ nhớ trình duyệt để duy trì giữa các lần truy cập.
- **Tích hợp REST API có kiểu dữ liệu:** Hàm API dùng `fetch` của trình duyệt, đính kèm bearer token và mã định danh analytics ẩn danh khi phù hợp, xử lý lỗi HTTP/API, đồng thời hỗ trợ request JSON, tải tệp multipart bằng `FormData` và tải xuống dưới dạng blob. Rewrite của Next.js chuyển `/api/backend/:path*` tới backend được cấu hình bằng `XFILE_BACKEND_URL`, để trình duyệt gọi qua cùng origin của frontend.
- **Giao diện chia sẻ tệp có tương tác:** Trang tải lên hỗ trợ chọn tệp và kéo-thả. Form/màn hình xử lý tương tác phía client, trạng thái đang tải/lỗi và các thao tác chia sẻ. Thư viện `qrcode` tạo ảnh QR cho liên kết chia sẻ.
- **Trình bày analytics:** Màn hình Analytics gọi API để lấy số liệu của tệp được chọn theo khoảng 7, 30 hoặc 90 ngày. Biểu đồ cột theo ngày được dựng bằng các phần tử React thông thường và CSS; dự án không dùng thư viện biểu đồ chuyên dụng.
- **CSS và tài nguyên giao diện:** Ứng dụng dùng CSS tự viết ở cấp toàn cục và theo từng nhóm màn hình, CSS custom properties cho giao diện sáng/tối, tài nguyên SVG và font Inter/Manrope dạng variable. Tailwind CSS cùng PostCSS plugin có trong dependency/cấu hình, nhưng phần giao diện đã kiểm tra chủ yếu được tạo bằng CSS thay vì các utility class của Tailwind.

Frontend đảm nhiệm trình bày và tương tác, không phải ranh giới bảo mật: backend chịu trách nhiệm xác thực request và áp dụng quyền sở hữu tệp, quyền truy cập liên kết cũng như điều kiện hết hạn.

## 2.3. Data Model and Analytics Metrics

### 2.3.1. Core Relational Data

The data model centers on:

- `User` → owns zero or more `File` records.
- `File` → has a storage key and can be associated with multiple `Link` records.
- `Link` → carries a slug, access mode, status, expiration configuration, and download counters.
- `LinkTeam` and `LinkEmailAllowlist` → represent additional recipient restrictions.
- `LinkAnalyticsEvent` → records a `view` or `download` event, a visitor hash, and a timestamp.

Foreign keys and indexes support ownership checks, link lookup, cleanup, and time-bounded analytics queries. Deleting a link cascades its event records; file deletion and cleanup behavior is coordinated by backend services.

### 2.3.2. Analytics Metrics

The Analytics API supports:

- **View count:** Number of recorded link metadata views.
- **Download count:** Number of successful downloads recorded by the backend.
- **Unique visitors:** Distinct anonymous browser identifiers, counted by the stored hash.
- **Last accessed:** Timestamp of the latest recorded view or download.
- **Per-file analytics:** Events and download counters are aggregated across the selected file's non-deleted links.
- **Daily series and recent activity:** Daily view/download values for 7, 30, or 90 days and up to 20 recent events.

The visitor identifier is randomly generated by the browser and persisted in local storage. The backend stores its SHA-256 hash instead of the original identifier. This is a pseudonymous analytics measure, not a verified count of distinct people: clearing browser storage or using another browser/device produces a different identifier.

### 2.3.3. Link Access and Expiration Metrics

The service distinguishes download count from access count. A successful download increments the link's download and access counters. A time-limited link uses `expires_at`; a count-limited link uses `max_access_count`. Guest links are assigned a 24-hour expiration. An expired or disabled link is rejected by the backend before file access.

## 2.4. Application Data Pipeline

### 2.4.1. Upload and Download Processing

**Upload:** The client sends a multipart request. The upload interceptor applies request/file limits and writes to temporary storage. The service validates ownership or guest conditions, sanitizes the filename, moves the file into its permanent storage location, and stores the file record in PostgreSQL.

**Download:** The client requests a link's download route. The service checks that the link exists and is active, applies expiration and download-count rules, validates password and recipient restrictions where configured, verifies the physical file exists, increments counters, records the download event, and returns a stream response.

### 2.4.2. Analytics Event Recording and Query Processing

View events are recorded when a valid public link's metadata is requested; the authenticated owner is excluded from view counting. Download events are recorded after the download has passed access and file-existence checks. Analytics queries aggregate event rows by file and time window. The frontend renders the returned series as a daily chart and shows totals and recent events.

Analytics depend on the database migration that creates the event table. Historical event dates and visitor identifiers cannot be reconstructed for activity that occurred before that migration; previously accumulated download counters remain available as counters but do not provide historical event detail.

# CHAPTER 3. INSTALLATION AND RESULTS

## 3.1. Installation and Environment Preparation

### Prerequisites

- A supported Node.js installation and npm.
- The frontend and backend repositories.
- A PostgreSQL database reachable from the backend.
- Sufficient local disk space for uploaded files.

### Backend setup

From the backend directory:

```powershell
npm install
npm run prisma:generate
npm run prisma:deploy
npm run start:dev
```

Configure the backend environment without committing secrets. The application requires a database connection setting (`DATABASE_URL` through the Prisma configuration), and may use `PORT`, `UPLOAD_DIR`, JWT/mail settings, and other service-specific variables. Use the project's environment template or team-provided configuration; do not copy credentials into source control.

### Frontend setup

From the frontend directory, set the backend address if it is not listening on port 3000, then start Next.js:

```powershell
$env:XFILE_BACKEND_URL = "http://localhost:3000"
npm install
npm run dev
```

Open the local address printed by Next.js. If the backend already occupies port 3000, Next.js may select another port. The frontend sends API requests through its `/api/backend` rewrite.

## 3.2. Components and Metrics Used

| Component | Responsibility |
|---|---|
| Next.js frontend | Account, upload, sharing, dashboard, and analytics user interfaces |
| NestJS API | Authentication, authorization, upload/download routes, link rules, and analytics API |
| PostgreSQL | User, file, link, access-rule, and analytics-event metadata |
| Prisma | Schema management, migrations, generated client, and database access |
| Local filesystem | Temporary and permanent uploaded file contents |
| Multer | Multipart upload parsing and upload limits |
| JWT and bcrypt | Request authentication and password hashing |

The Analytics page presents views, downloads, unique visitors, latest access, daily activity, and recent events. The selectable analytics windows are 7, 30, and 90 days.

## 3.3. Deployment and Execution

The development environment runs the backend and frontend as separate processes. The frontend rewrite connects browser requests to the backend, while the backend connects to PostgreSQL and reads/writes local files. The expected local endpoints are:

- **Frontend:** the URL printed by `npm run dev`.
- **Backend:** `http://localhost:3000` unless `PORT` overrides it.
- **Swagger API documentation:** `http://localhost:3000/api/docs`.
- **Health check:** the backend health route.

The analytics migration is located in `prisma/migrations/20261113200000_link_analytics/`. Apply it to the configured database with `npm run prisma:deploy` before using the Analytics API. The migration and generated Prisma client have been prepared and the code has been built and tested; this report does not claim that the migration has already been applied to a live/shared database.

## 3.4. Project Structure and Configuration

The workspace contains two repositories:

- **Frontend:** `src/app/` contains route pages; `src/components/` contains screens and shared UI; `src/lib/api.ts` contains API types and request helpers; `src/styles/` contains feature styles; `next.config.ts` configures the backend rewrite.
- **Backend:** `src/auth/`, `src/users/`, `src/files/`, and `src/links/` contain feature modules; `src/storage/` implements filesystem operations; `src/prisma/` provides database access; `prisma/schema.prisma` and `prisma/migrations/` define the data model and database changes.

### 3.4.1. Metrics Collection and Database Configuration

The backend owns metric/event collection. It records successful view and download events in `link_analytics_events`, including `link_id`, event type, visitor hash, and timestamp. Indexes support queries by link and creation time, event type, and visitor hash. File-level reports aggregate active/non-deleted links associated with the same file.

Database connection strings and other credentials belong in environment configuration, not in source files or the report. The analytics migration must be applied to the same database used by the running backend.

### 3.4.2. Frontend Analytics and API Configuration

The API client attaches the bearer token for authenticated requests and adds `x-analytics-visitor-id` for browser requests. The Analytics screen selects a file, queries `/links/:id/analytics?days=7|30|90`, and renders returned values. It includes loading and API-error states rather than treating a failed request as valid zero-valued statistics.

The Next.js rewrite target can be changed through `XFILE_BACKEND_URL`. Because the browser calls the frontend origin, local development does not require the browser to call the backend host directly.

## 3.5. Implementation Results and Evaluation

### 3.5.1. Backend and Frontend Verification

The following code-level checks were run during implementation:

- Prisma client generation completed successfully.
- Focused backend link-service tests passed: **15 tests**.
- Backend NestJS build completed successfully.
- Backend lint completed with existing warnings in unrelated files; no lint errors remained in the analytics changes.
- Frontend TypeScript check completed successfully.
- Frontend build completed successfully.
- Targeted frontend lint completed with an existing `<img>` optimization warning and no errors.

These checks validate compilation and service-level behavior. They do not constitute a live-database migration test, deployment test, or production load/security assessment.

### 3.5.2. User Interface Results

The following sections describe xFile's interface and user workflows. Each section includes a presentation script and a placeholder for an actual screenshot. Pages identified as demonstrations do not represent data or operations persisted by the backend.

#### 3.5.2.1. Home Page and Public Navigation

The home page introduces xFile, its key benefits, and entry points for uploading a file, registering, or signing in. The public navigation provides quick access to the home, sign-in, and registration pages; the interface also includes a light/dark theme toggle. The Terms of Service page is accessible from the footer. Note: the home page currently states that guests can upload files up to 200 MB, while the actual guest-upload API limit is 50 MB.

**Presentation script:** “This is the xFile home page. Users can learn about the system, start uploading a file without an account, or create an account to access advanced file-management and sharing features.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.1 – xFile home page and navigation]`

#### 3.5.2.2. Account Registration and Email Verification

The registration form collects an email address, username, password, and password confirmation. Before submitting, the interface validates the email format, username rules, and password strength. After the account is created, the user enters the six-digit OTP sent to their email to verify the account.

**Presentation script:** “Users create an account with an email address and username. The system requires email verification with an OTP before they can sign in and manage files.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.2 – Registration form and OTP entry screen]`

#### 3.5.2.3. Sign-In and Session Management

Users sign in with their email address and password. After successful sign-in, the interface navigates to the Dashboard. Users who do not yet have an account can go to registration or password recovery. The signed-in session is used for requests that require authentication.

**Presentation script:** “After verifying their email, users sign in to access their personal workspace. The file- and team-management screens use this session to make authenticated API requests.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.3 – Sign-in screen]`

#### 3.5.2.4. Password Recovery and Reset

Users enter their email address to request an OTP, verify the code, and create a new password. The interface validates the OTP, password length and composition, and whether the password confirmation matches. This workflow is connected to the corresponding authentication APIs.

**Presentation script:** “If users forget their password, they can request an OTP by email, verify the code, and set a new password without signing in first.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.4 – OTP request, verification, and password reset screens]`

#### 3.5.2.5. File Upload With or Without an Account

The upload screen supports selecting a file from the device or dragging and dropping it. Guests can upload files up to 50 MB and receive a share link that expires after 24 hours; signed-in users can upload files up to 500 MB. After a successful upload, the system creates a share link. The interface includes a tab for entering a URL, but the backend does not currently support creating a share link from a URL; attempting this displays an unavailable-feature message.

**Presentation script:** “xFile supports quick sharing for guests and larger file uploads for signed-in users. After selecting a file from their device, users create a link and proceed to the sharing screen.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.5 – File drop zone, file picker, and upload-size limits]`

#### 3.5.2.6. Creating a Link and Configuring Access

Signed-in users can select a file and configure its link: public, private, restricted by email, or restricted to a team; enable password protection; choose no expiration, expiration by time, or expiration after a download limit; and set a custom path. A summary screen displays the settings before the file and link creation request is sent to the backend. The backend does not currently support editing an existing link's settings, so users must create a new link to apply different settings.

**Presentation script:** “When creating a link, the owner chooses who can access it and can set a password, expiration time, or download limit. The summary makes it possible to review the configuration before creating the link.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.6 – Link creation form and sharing-settings summary]`

#### 3.5.2.7. Sharing Links and QR Codes

After a link is created, the confirmation page displays the file information, sharing status, URL, and QR code. Users can copy the link or use the device's sharing feature when supported by the browser. For team links, the team interface also supports viewing and downloading the QR code as a PNG image.

**Presentation script:** “Once a link is created, users can share its URL directly or share the QR code. Recipients can scan the code to open the corresponding sharing page or link.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.7 – Link-ready page with URL and QR code]`

#### 3.5.2.8. Opening a Share Link and Downloading a File

Recipients open a share link to view file information and download the file. Before returning the file, the backend checks the link status, expiration, password, and configured access conditions. Expired or invalid links, or links whose access conditions are not met, cannot be used to download the file.

**Presentation script:** “Recipients do not need to access the owner's management dashboard. When a link is opened, the system checks access permissions on the backend before allowing the file to be downloaded.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.8 – Recipient file-details and download page, including a password-protected link if available]`

#### 3.5.2.9. Dashboard and Link Management

The Dashboard displays the number of active links, visits, downloads, and links nearing expiration. The list supports searching by filename or link, filtering by status or access mode, sorting, and pagination. Users can open the sharing page, view analytics, or delete a link. The edit-permissions/extend button displays a message that the backend does not yet support updating an existing link.

**Presentation script:** “The Dashboard helps owners monitor their links, quickly find them by name or status, and use the supported management actions, such as opening the sharing page, viewing analytics, and deleting a link.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.9 – Dashboard table, filters, and summary metrics]`

#### 3.5.2.10. View and Download Analytics

The Analytics page lets users select a file and a 7-, 30-, or 90-day period. It displays views, downloads, unique anonymous browser visitors, the most recent access time, all-time totals, a daily activity chart, and a recent-activity list. Loading and API-error states are shown separately.

**Presentation script:** “Owners can select a file and time period to review sharing activity. The analytics include view and download totals, a daily chart, and recent events. Unique visitors are estimated using an anonymous browser identifier.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.10 – Analytics page with time-range selector, metrics, and chart]`

#### 3.5.2.11. Team Management and File Sharing

The Team Management page supports creating, renaming, and deleting teams; viewing members; inviting members by email; updating roles; removing members; leaving a team; and transferring ownership, subject to permissions. Users can share an existing link with a team, set a sharing expiration, remove a link from the team, create or download a QR code, and download a file using QR content. A password-protected link may require a password for download.

**Presentation script:** “In addition to personal sharing, xFile supports team collaboration. Owners and administrators can manage members and shared links, while QR codes provide a convenient way to open or download files.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.11 – Team management page, member list, and team links]`

#### 3.5.2.12. Account and Appearance Settings

The Settings page lets users update their display name, change their password, choose a light or dark theme, and sign out. After a successful password change, the current session ends and the user is redirected to the sign-in page.

**Presentation script:** “Users can update their profile information, change their password, and customize the appearance. Profile and password updates are sent to the backend.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.12 – Account, security, and appearance settings]`

#### 3.5.2.13. Notifications – Demonstration Interface

The Notifications page currently uses a sample-data list. Users can switch between all and unread notifications, mark notifications as read, and view demonstration dialogs. Events such as links nearing expiration, link reports, or new team members are not currently supplied by a backend notification service.

**Presentation script:** “This page demonstrates how notifications are presented and handled. Its current content is sample data in the interface, not notifications synchronized from the backend.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.13 – Notifications page and all/unread filters]`

#### 3.5.2.14. Terms of Service – Illustrative Content

The Terms of Service page displays sections about service use, account responsibilities, file access, and privacy. The content is explicitly marked as illustrative and should be replaced with the official policy before release.

**Presentation script:** “The Terms of Service page introduces key topics related to using the service and sharing files. Its current content is illustrative and is not the final legal policy.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.14 – Terms of Service page]`

#### 3.5.2.15. UI States – Demonstration Page

The UI States page presents design states such as default, error, and disabled form fields; upload progress; oversized files; empty lists; and confirmation dialogs. This is an interactive demonstration page and does not perform sample actions such as deleting a link or cancelling an upload against real data.

**Presentation script:** “This page brings together interface states to demonstrate how the system responds to common situations. The interactions here are for demonstrating UI states only.”

**Screenshot placeholder:** `[Insert screenshot 3.5.2.15 – UI States page with error, upload, and confirmation states]`

### 3.5.3. Functional Verification and Limitations

**Recommended end-to-end verification after migration:**

1. Start PostgreSQL, backend, and frontend with valid environment settings.
2. Apply the analytics migration and confirm backend startup succeeds.
3. Sign in as a file owner and create or select a file with a share link.
4. Open the public share link in a separate browser/profile and confirm the view count increases.
5. Download the file successfully and confirm the download count and recent activity update.
6. Refresh from the same browser and confirm views increase while the anonymous unique-visitor count remains unchanged.
7. Open the link as the owner and confirm it does not add a view.
8. Change the range to 7, 30, and 90 days and confirm the cards and daily chart reload.
9. Request another user's link analytics and confirm that the API does not disclose that user's data.

**Current limitations:**

- File bytes are stored on local disk. A second backend instance or another machine cannot access them unless storage is migrated to a shared object-storage service or shared volume.
- Guest uploads are limited to 50 MB and guest links expire after 24 hours; authenticated uploads have a 500 MB per-file limit.
- Analytics begin accumulating after the migration is applied. Existing download counters can be shown, but pre-migration dates, views, and visitor identities cannot be recreated.
- Unique visitors are approximated by a persistent browser identifier. Different browsers/devices or cleared browser storage are counted separately; this is not person-level identity.
- The Analytics API has been build- and unit-tested, but should still be exercised against the configured PostgreSQL database after migration.
- The project is not configured in the inspected repositories as a fully orchestrated Docker Compose deployment.
- Notifications and the terms/UI-state pages contain demonstrative content rather than live notification delivery or finalized policy. Editing or extending an existing share link and creating a share link directly from an external URL are not currently supported.
- Production hardening—shared durable storage, backups, rate limiting, operational monitoring, HTTPS/reverse-proxy setup, and load testing—remains necessary before a public production deployment.

# CONCLUSION

## 1. Achievements

xFile brings together a typed web frontend, a modular API, relational metadata, local file storage, and configurable sharing links. The implemented workflows cover user authentication, uploads, public and restricted links, time- and download-count expiration, and file downloads. Analytics has been added to record views and downloads, calculate anonymous unique visitors and last access, aggregate metrics per file, and display daily and recent activity in the frontend.

The codebase passes the focused backend tests, backend build, frontend type checking, and frontend production build. The analytics migration must still be applied to the target database before the feature can be verified end to end there.

## 2. Future Development Direction

1. Replace or complement local disk with S3-compatible/object storage and define lifecycle/backup policies.
2. Add integration tests that apply migrations to a disposable PostgreSQL database and exercise real upload, view, download, and analytics requests.
3. Complete backend APIs for remaining screens, including team administration and password recovery, or clearly remove/label unsupported UI.
4. Add pagination and retention/cleanup policies for event data as traffic grows.
5. Improve analytics privacy controls, document visitor-ID retention, and consider consent requirements for deployment jurisdictions.
6. Add rate limiting, structured operational logging, health/readiness checks, deployment configuration, and load testing.
7. Add authorization and security review for all share-link modes and production deployment configuration.

# REFERENCES

1. xFile backend source code and schema: [cloud-computing-xFile-backend](../cloud-computing-xFile-backend/), especially `prisma/schema.prisma`, `src/links/`, `src/files/`, and `src/storage/`.
2. xFile backend database design: [Database Design.md](../cloud-computing-xFile-backend/doc/Database%20Design.md).
3. xFile backend API documentation (when the backend is running): `http://localhost:3000/api/docs`.
4. Next.js documentation: https://nextjs.org/docs
5. React documentation: https://react.dev/learn
6. NestJS documentation: https://docs.nestjs.com/
7. Prisma documentation: https://www.prisma.io/docs
8. PostgreSQL documentation: https://www.postgresql.org/docs/
9. JSON Web Token (JWT) introduction: https://jwt.io/introduction
