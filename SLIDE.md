# xFile — Cloud File-Sharing Platform

**Cloud Computing Course Project / Đồ án học phần Điện toán đám mây**

Team / Nhóm: [Add team members / Bổ sung thành viên]  
Instructor / Giảng viên: [Add instructor / Bổ sung giảng viên]

> **Implementation note:** xFile demonstrates cloud file-sharing concepts. The current backend stores file contents on its local filesystem; it is not a production deployment of distributed cloud object storage.
>
> **Lưu ý triển khai:** xFile minh họa các khái niệm chia sẻ tệp trên đám mây. Backend hiện lưu nội dung tệp trên hệ thống tệp cục bộ, chưa phải dịch vụ object storage phân tán dùng cho production.

## Table of Contents / Mục lục

1. [Part I — Introduction to the Project / Giới thiệu dự án](#part-i): [Reason](#slide-1), [goals](#slide-2).
2. [Part II — Theoretical Background / Cơ sở lý thuyết](#part-ii): [Cloud file-sharing basics](#slide-3), [core technologies](#slide-4).
3. [Part III — Project Implementation and Results / Triển khai và kết quả](#part-iii): [Project scope](#slide-5), [architecture](#slide-6), [features](#slide-7), [workflows](#slide-8), [data and storage](#slide-9), [access control and analytics](#slide-10), [verification and future work](#slide-11), and [conclusion](#slide-12).

<a id="part-i"></a>
## Part I — Introduction to the Project / Giới thiệu dự án

<a id="slide-1"></a>
### Slide 1 — Reason for Choosing the Project / Lý do chọn đề tài

#### English

- File sharing is a common need for students, teams, and organizations.
- Uncontrolled links can expose files; users need ways to limit access and link lifetime.
- The project brings together cloud-computing topics: web clients, APIs, identity, databases, and file storage.
- xFile provides a practical way to study the separation of file metadata from file contents.

#### Tiếng Việt

- Chia sẻ tệp là nhu cầu phổ biến của sinh viên, nhóm làm việc và tổ chức.
- Liên kết không được kiểm soát có thể làm lộ dữ liệu; người dùng cần giới hạn quyền truy cập và thời hạn.
- Đề tài kết hợp các nội dung điện toán đám mây: web client, API, định danh, cơ sở dữ liệu và lưu trữ tệp.
- xFile giúp nghiên cứu thực tế việc tách metadata khỏi nội dung tệp.

<a id="slide-2"></a>
### Slide 2 — Goals of the Project / Mục tiêu dự án

#### English

- Build a web application to upload, manage, share, and download files.
- Support both registered users and guests.
- Provide configurable link access and expiration rules.
- Enable team-based sharing and owner-facing usage analytics.
- Demonstrate a layered application architecture while identifying what is still needed for production cloud storage.

#### Tiếng Việt

- Xây dựng ứng dụng web để tải lên, quản lý, chia sẻ và tải tệp.
- Hỗ trợ cả người dùng đã đăng ký và khách.
- Cho phép cấu hình quyền truy cập và thời hạn liên kết.
- Hỗ trợ chia sẻ theo nhóm và cung cấp thống kê cho chủ sở hữu.
- Minh họa kiến trúc ứng dụng nhiều lớp, đồng thời xác định các thành phần còn thiếu để triển khai lưu trữ đám mây production.

<a id="part-ii"></a>
## Part II — Theoretical Background / Cơ sở lý thuyết

<a id="slide-3"></a>
### Slide 3 — Cloud File-Sharing Platforms: Basic Concepts / Nền tảng chia sẻ tệp đám mây: Khái niệm cơ bản

#### English

- A user uploads a file to a service; recipients access it through a share link.
- A typical system includes a client, API, identity/access checks, metadata database, and file storage.
- **File contents** are the binary data; **metadata** describes owner, name, size, storage key, and sharing rules.
- Access policies may be public, private, password-protected, or restricted to selected recipients.
- Expiration and download limits help control how long or how often a link can be used.
- Scalable cloud services commonly use shared or object storage; xFile currently uses local disk.

#### Tiếng Việt

- Người dùng tải tệp lên dịch vụ; người nhận truy cập thông qua liên kết chia sẻ.
- Hệ thống điển hình gồm client, API, kiểm tra định danh/quyền truy cập, cơ sở dữ liệu metadata và nơi lưu tệp.
- **Nội dung tệp** là dữ liệu nhị phân; **metadata** mô tả chủ sở hữu, tên, dung lượng, storage key và quy tắc chia sẻ.
- Chính sách truy cập có thể công khai, riêng tư, bảo vệ bằng mật khẩu hoặc giới hạn người nhận.
- Thời hạn và giới hạn lượt tải giúp kiểm soát thời gian hoặc số lần sử dụng liên kết.
- Dịch vụ đám mây có khả năng mở rộng thường dùng shared/object storage; xFile hiện dùng ổ đĩa cục bộ.

<a id="slide-4"></a>
### Slide 4 — Core Technologies / Công nghệ cốt lõi

#### English

- **Frontend:** Next.js 16 App Router, React 19, and TypeScript.
- **Frontend techniques:** Reusable components, React hooks and Context, typed `fetch` API helper, drag-and-drop upload, CSS themes, and QR-code generation.
- **Backend:** NestJS 12 REST API with request validation and authentication guards.
- **Database:** PostgreSQL with Prisma ORM for relational metadata and migrations.
- **File handling and security:** Multer multipart uploads, local filesystem storage, JWT authentication, and bcrypt password hashing.
- **Developer tools:** Swagger API documentation, Vitest tests, ESLint, and Oxlint.

#### Tiếng Việt

- **Frontend:** Next.js 16 App Router, React 19 và TypeScript.
- **Kỹ thuật frontend:** Component tái sử dụng, React hooks và Context, hàm `fetch` có kiểu dữ liệu, kéo-thả tệp, giao diện CSS và tạo mã QR.
- **Backend:** REST API NestJS 12, có kiểm tra request và guard xác thực.
- **Cơ sở dữ liệu:** PostgreSQL với Prisma ORM để quản lý metadata quan hệ và migration.
- **Xử lý tệp và bảo mật:** Upload multipart bằng Multer, lưu tệp cục bộ, xác thực JWT và băm mật khẩu bằng bcrypt.
- **Công cụ phát triển:** Swagger tài liệu hóa API, Vitest kiểm thử, ESLint và Oxlint kiểm tra mã nguồn.

<a id="part-iii"></a>
## Part III — Project Implementation and Results / Triển khai và kết quả dự án

<a id="slide-5"></a>
### Slide 5 — Project Scope and Target Users / Phạm vi và người dùng mục tiêu

#### English

- **Scope:** Account workflows, file uploads, configurable share links, downloads, team sharing, and file-level analytics.
- **Registered users:** Upload files up to 500 MB per file, manage links, and review analytics.
- **Guests:** Upload files up to 50 MB; guest links expire after 24 hours.
- **Recipients:** Access and download files when they meet the link's configured requirements.
- **Team owners and members:** Manage team membership and share eligible links with their team.
- File contents are stored locally; production object storage and multi-instance deployment are outside the current implementation.

#### Tiếng Việt

- **Phạm vi:** Tài khoản, tải tệp, liên kết chia sẻ có cấu hình, tải xuống, chia sẻ nhóm và analytics theo tệp.
- **Người dùng đã đăng ký:** Tải tệp tối đa 500 MB mỗi tệp, quản lý liên kết và xem thống kê.
- **Khách:** Tải tệp tối đa 50 MB; liên kết khách hết hạn sau 24 giờ.
- **Người nhận:** Truy cập và tải tệp khi đáp ứng các điều kiện của liên kết.
- **Chủ sở hữu và thành viên nhóm:** Quản lý thành viên và chia sẻ liên kết phù hợp với nhóm.
- Nội dung tệp lưu cục bộ; object storage production và triển khai nhiều instance chưa nằm trong phiên bản hiện tại.

<a id="slide-6"></a>
### Slide 6 — System Architecture / Kiến trúc hệ thống

#### English

```text
Browser → Next.js frontend → /api/backend rewrite → NestJS REST API
                                      ├→ PostgreSQL (metadata)
                                      └→ Local filesystem (file contents)
```

- The frontend presents the interface and sends API requests.
- The backend validates requests, applies access rules, and coordinates file and database operations.
- PostgreSQL stores users, files, links, teams, and analytics events.
- File bytes are stored separately from database metadata.

#### Tiếng Việt

```text
Trình duyệt → Frontend Next.js → Rewrite /api/backend → NestJS REST API
                                             ├→ PostgreSQL (metadata)
                                             └→ Hệ thống tệp cục bộ (nội dung tệp)
```

- Frontend hiển thị giao diện và gửi request đến API.
- Backend kiểm tra request, áp dụng quy tắc truy cập và điều phối thao tác với tệp/cơ sở dữ liệu.
- PostgreSQL lưu người dùng, tệp, liên kết, nhóm và sự kiện analytics.
- Nội dung tệp được lưu riêng với metadata trong cơ sở dữ liệu.

<a id="slide-7"></a>
### Slide 7 — Main Features / Chức năng chính

#### English

- Account registration, email OTP verification, sign-in, and profile management.
- Authenticated and guest uploads with different file-size limits.
- Share links with supported public, private, password, email, or team access rules.
- Link expiration by time or download count.
- Team and member management, link deletion, and QR-code sharing.
- Dashboard for link management and analytics for views, downloads, and recent activity.

#### Tiếng Việt

- Đăng ký tài khoản, xác minh email bằng OTP, đăng nhập và quản lý hồ sơ.
- Tải tệp cho người dùng đã đăng nhập và khách với giới hạn dung lượng khác nhau.
- Liên kết chia sẻ với các chế độ công khai, riêng tư, mật khẩu, email hoặc nhóm được hỗ trợ.
- Liên kết hết hạn theo thời gian hoặc số lượt tải.
- Quản lý nhóm/thành viên, xóa liên kết và chia sẻ bằng mã QR.
- Dashboard quản lý liên kết; analytics thống kê lượt xem, tải và hoạt động gần đây.

<a id="slide-8"></a>
### Slide 8 — End-to-End Workflows / Quy trình đầu-cuối

#### English

- **Upload:** Select or drop a file → send multipart request → backend checks limits → store file and metadata → create a share link.
- **Share/download:** Recipient opens a link → backend checks status, expiration, password, and restrictions → authorized file is streamed to the recipient.
- **Analytics:** Backend records view/download events → owner requests metrics → frontend displays totals, daily activity, and recent events.

#### Tiếng Việt

- **Tải lên:** Chọn hoặc kéo-thả tệp → gửi request multipart → backend kiểm tra giới hạn → lưu tệp và metadata → tạo liên kết chia sẻ.
- **Chia sẻ/tải xuống:** Người nhận mở liên kết → backend kiểm tra trạng thái, thời hạn, mật khẩu và quyền → truyền tệp nếu được phép.
- **Analytics:** Backend ghi nhận lượt xem/tải → chủ sở hữu yêu cầu thống kê → frontend hiển thị tổng số, hoạt động theo ngày và sự kiện gần đây.

<a id="slide-9"></a>
### Slide 9 — Data Model and Storage / Mô hình dữ liệu và lưu trữ

#### English

- **User** owns **File** records and teams.
- **File** stores metadata and a storage key; the file contents are stored outside PostgreSQL.
- **Link** defines access mode, status, and expiration for a file.
- **Team**, **TeamMember**, **LinkTeam**, and **LinkEmailAllowlist** represent team and recipient restrictions.
- **LinkAnalyticsEvent** records event type, visitor hash, and timestamp.
- Multer receives uploads; the backend storage service writes file contents to the configured local directory.

#### Tiếng Việt

- **User** sở hữu các bản ghi **File** và nhóm.
- **File** lưu metadata và storage key; nội dung tệp được lưu ngoài PostgreSQL.
- **Link** quy định chế độ truy cập, trạng thái và thời hạn của tệp.
- **Team**, **TeamMember**, **LinkTeam** và **LinkEmailAllowlist** biểu diễn quyền nhóm và giới hạn người nhận.
- **LinkAnalyticsEvent** lưu loại sự kiện, visitor hash và thời điểm.
- Multer tiếp nhận tệp tải lên; dịch vụ storage của backend ghi nội dung vào thư mục cục bộ được cấu hình.

<a id="slide-10"></a>
### Slide 10 — Access Control and Analytics / Kiểm soát truy cập và phân tích

#### English

- JWT protects authenticated API operations; the backend enforces ownership and link permissions.
- Link policies include passwords, email/team restrictions, expiration times, and download-count limits.
- Analytics report views, successful downloads, estimated unique browser visitors, last access, and daily activity.
- The browser creates an anonymous visitor ID; the backend stores its hash.
- Unique visitors are estimates by browser identifier, not verified people; analytics are request-based, not real-time streaming.

#### Tiếng Việt

- JWT bảo vệ các thao tác API cần đăng nhập; backend áp dụng quyền sở hữu và quyền truy cập liên kết.
- Quy tắc liên kết gồm mật khẩu, giới hạn email/nhóm, thời hạn và số lượt tải.
- Analytics thống kê lượt xem, lượt tải thành công, khách truy cập trình duyệt ước tính, lần truy cập gần nhất và hoạt động theo ngày.
- Trình duyệt tạo visitor ID ẩn danh; backend chỉ lưu mã hash.
- Khách truy cập duy nhất là ước tính theo trình duyệt, không phải danh tính người đã xác minh; analytics tải theo request, không truyền liên tục thời gian thực.

<a id="slide-11"></a>
### Slide 11 — Results, Limitations, and Future Work / Kết quả, hạn chế và hướng phát triển

#### English

- The project report records successful frontend type-check/build and backend build.
- It also records **15 focused backend link-service tests** passing.
- These checks verify code-level behavior, not a production deployment or live-database end-to-end operation.
- Current limitations: local-disk storage, no redundant multi-instance storage, and no backend support for creating links from external URLs or editing existing links.
- Future work: S3-compatible/object storage, shared deployment architecture, integration testing, monitoring, rate limiting, and production hardening.

#### Tiếng Việt

- Báo cáo dự án ghi nhận frontend type-check/build và backend build hoàn tất thành công.
- Báo cáo cũng ghi nhận **15 kiểm thử tập trung cho link service của backend** đã chạy thành công.
- Các kiểm tra này xác nhận hành vi ở mức mã nguồn, không chứng minh đã triển khai production hoặc kiểm thử end-to-end với cơ sở dữ liệu đang chạy.
- Hạn chế hiện tại: lưu tệp trên ổ đĩa cục bộ, chưa có lưu trữ dự phòng cho nhiều instance, backend chưa hỗ trợ tạo link từ URL ngoài hoặc chỉnh sửa link đã có.
- Hướng phát triển: S3/object storage, kiến trúc triển khai dùng chung, kiểm thử tích hợp, giám sát, giới hạn request và hoàn thiện production.

<a id="slide-12"></a>
### Slide 12 — Conclusion / Kết luận

#### English

- xFile combines a web frontend, REST API, relational metadata, file storage, access control, and analytics.
- It demonstrates registered-user and guest sharing, configurable links, and team collaboration.
- The project is a course prototype and a foundation for future scalable cloud-storage deployment.

**Thank you — Questions?**

#### Tiếng Việt

- xFile kết hợp frontend web, REST API, metadata quan hệ, lưu trữ tệp, kiểm soát truy cập và analytics.
- Dự án minh họa chia sẻ cho người dùng đăng ký/khách, liên kết có cấu hình và cộng tác nhóm.
- Đây là nguyên mẫu học phần và nền tảng cho hướng triển khai lưu trữ đám mây có khả năng mở rộng.

**Xin cảm ơn — Câu hỏi?**
