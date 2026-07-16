# Product Requirements Document (PRD)
## CampCare - University Maintenance Portal

---

## 1. Project Overview & Objectives

### 1.1 Problem Statement
The university currently manages maintenance requests manually through phone calls, paper forms, WhatsApp messages, and office visits. This leads to:
* Significant delays in resolving repairs.
* Lost or missing maintenance records.
* Lack of accountability and transparent tracking for request status.
* Inability of administrators to monitor efficiency and generate performance reports.

### 1.2 System Objective
To build a secure, full-stack, web-based maintenance request and tracking portal that allows students and staff to submit complaints, maintenance officers to update progress, and administrators to oversee operations, assign tasks, and analyze performance data.

---

## 2. Technical Stack

* **Frontend**: SvelteKit
  * **Architecture**: Backend-For-Frontend (BFF) pattern with Server-Side Rendering (SSR). All communication with the main API backend is handled server-side (`+page.server.ts` or `+server.ts` endpoints), ensuring backend API URLs, secrets, and headers are hidden from the browser's Network tab.
  * **Styling**: TailwindCSS & shadcn-svelte (modern components, customized color palette, responsive design, dark mode support).
* **Backend**: NestJS
  * **API Standard**: RESTful API.
  * **ORM**: Prisma.
* **Database**: PostgreSQL (Relational Database).
* **In-Memory Cache & Session Store**: Redis.
* **File Storage**: Cloudinary (for evidence images/files).
* **Real-time Communication**: Server-Sent Events (SSE) proxied through SvelteKit BFF.
* **Testing**:
  * Frontend: Vitest + Svelte Testing Library (Unit/Component), Playwright (E2E).
  * Backend: Jest (Unit), Supertest + Jest (Integration).
* **Deployment Target**: Hetzner VPS (Docker & Docker Compose, Nginx, Let's Encrypt).

---

## 3. User Roles & Access Control

| Role | Key Permissions | Dashboard Requirements |
| :--- | :--- | :--- |
| **Student / Staff** | Submit requests, track personal requests, add feedback/evidence, receive notifications. | Submit Form, Request History, Live Status Updates. |
| **Maintenance Officer** | View assigned requests, update request status, log progress comments, mark jobs as completed. | Assigned Tasks List, Update Status Modals, Task Logs. |
| **Administrator** | Manage users, edit/delete requests, assign tasks, view system logs, export reports (PDF/CSV). | User Management Table, Request Assignment Board, System Metrics. |

---

## 4. Key Functional Features

### 4.1 Authentication & Session Management
* **Single-Session Constraint**: Users can only be logged in from one device or browser session at a time.
  * *Implementation*: On successful login, check Redis for an existing session key (`user:session:<userId>`). If a session exists, delete it (invalidating the previous session/device) before storing the new session token.
  * *Storage*: Session tokens (UUID or cryptographically secure random string) are stored in Redis with a Time-To-Live (TTL) of 2 hours.
  * *Transmission*: SvelteKit BFF stores the session token in an HTTP-only, secure, SameSite=Strict cookie.
* **Password Hashing**: Bcrypt on the NestJS backend.
* **Domain Restrictions**: User registration is restricted to email domains specified in environment variables (e.g. `ALLOWED_DOMAINS=miva.university,student.miva.university`).

### 4.2 Service Request Submission & Category Management
* **Request Categories**:
  1. Faulty Electricity
  2. Damaged Furniture
  3. Leaking Pipes
  4. Internet Problems
  5. Classroom Equipment Issues
  6. Hostel Maintenance
* **Submission Form**:
  * Fields: Category (Dropdown), Title, Description, Priority (Low, Medium, High), Evidence Image/File Upload.
  * Validation: Strong frontend client-side validation (SvelteKit forms with TailwindCSS/shadcn-svelte styling) and NestJS backend validation (class-validator).

### 4.3 Assignment & Tracking Workflow
* **Workflow States**: `PENDING` -> `ASSIGNED` -> `IN_PROGRESS` -> `COMPLETED` / `REJECTED`.
* **Assignment**: Administrators assign `PENDING` requests to specific Maintenance Officers.
* **Status Updates**: Maintenance officers transition requests through states. Each transition creates a record in `StatusUpdateLog` and logs the timestamp and officer notes.

### 4.4 Advanced Features
1. **File/Image Upload**: Upload fault evidence images directly to Cloudinary. The SvelteKit BFF receives the image, forwards it to NestJS, which uploads it to Cloudinary and saves the image URL and public ID in the database.
2. **Real-time In-App Notifications**:
   * SvelteKit BFF exposes an SSE stream (`/api/events`) to the client.
   * NestJS publishes events to Redis Pub/Sub. SvelteKit BFF listens to Redis and streams updates to the browser for instant toast notifications.
3. **Email Notifications**:
   * Sent automatically on key lifecycle events:
     * Student: "Your request has been submitted" / "Your request is assigned" / "Your request is completed".
     * Officer: "You have been assigned a new maintenance request".
   * Handled by NestJS mail module via SMTP.
4. **Audit Trail**: Every critical action (login, assignment, status change, user deletion) is logged in the `AuditLog` table.
5. **Data Export**: Export maintenance request reports to PDF or CSV (Admin dashboard).
6. **Search, Filter, and Pagination**: Full control over requests database table by status, category, date range, or search string.

---

## 5. Database Schema (Prisma)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  STUDENT_STAFF
  MAINTENANCE_OFFICER
  ADMIN
}

enum RequestStatus {
  PENDING
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  REJECTED
}

enum Priority {
  LOW
  MEDIUM
  HIGH
}

model User {
  id           String             @id @default(uuid())
  email        String             @unique
  passwordHash String
  name         String
  role         Role               @default(STUDENT_STAFF)
  createdAt    DateTime           @default(now())
  updatedAt    DateTime           @updatedAt
  requests     ServiceRequest[]   @relation("UserRequests")
  assignments  Assignment[]       @relation("OfficerAssignments")
  logs         StatusUpdateLog[]
  auditLogs    AuditLog[]
}

model RequestCategory {
  id          String           @id @default(uuid())
  name        String           @unique
  description String?
  requests    ServiceRequest[]
}

model ServiceRequest {
  id             String            @id @default(uuid())
  title          String
  description    String
  status         RequestStatus     @default(PENDING)
  priority       Priority          @default(LOW)
  categoryId     String
  category       RequestCategory   @relation(fields: [categoryId], references: [id])
  studentStaffId String
  studentStaff   User              @relation("UserRequests", fields: [studentStaffId], references: [id])
  createdAt      DateTime          @default(now())
  updatedAt      DateTime          @updatedAt
  attachments    FileAttachment[]
  assignments    Assignment[]
  statusLogs     StatusUpdateLog[]
}

model FileAttachment {
  id               String         @id @default(uuid())
  serviceRequestId String
  serviceRequest   ServiceRequest @relation(fields: [serviceRequestId], references: [id], onDelete: Cascade)
  fileUrl          String
  cloudinaryPublicId String?
  fileType         String
  createdAt        DateTime       @default(now())
}

model Assignment {
  id                   String         @id @default(uuid())
  serviceRequestId     String
  serviceRequest       ServiceRequest @relation(fields: [serviceRequestId], references: [id], onDelete: Cascade)
  maintenanceOfficerId String
  maintenanceOfficer   User           @relation("OfficerAssignments", fields: [maintenanceOfficerId], references: [id])
  assignedAt           DateTime       @default(now())
  completedAt          DateTime?
}

model StatusUpdateLog {
  id               String         @id @default(uuid())
  serviceRequestId String
  serviceRequest   ServiceRequest @relation(fields: [serviceRequestId], references: [id], onDelete: Cascade)
  updatedById      String
  updatedBy        User           @relation(fields: [updatedById], references: [id])
  previousStatus   RequestStatus
  newStatus        RequestStatus
  comments         String?
  createdAt        DateTime       @default(now())
}

model AuditLog {
  id        String   @id @default(uuid())
  userId    String?
  user      User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
  action    String
  details   String
  createdAt DateTime @default(now())
}
```

---

## 6. BFF Integration Details & Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Browser as Browser Client
    participant SK as SvelteKit BFF (SSR Server)
    participant Redis as Redis Session & Cache
    participant Nest as NestJS API Backend
    participant Cloudinary as Cloudinary API
    participant DB as PostgreSQL DB

    Browser->>SK: POST /requests (Form with image)
    SK->>Nest: POST /requests (Forwarded payload & file)
    Nest->>Cloudinary: Upload File
    Cloudinary-->>Nest: Image URL & Public ID
    Nest->>DB: Save request + file records
    DB-->>Nest: Success
    Nest-->>SK: Success response
    SK-->>Browser: Redirect to /dashboard
```

---

## 7. Testing Requirements

* **NestJS Backend Tests**:
  * Unit tests: Services and guards (`jest`).
  * Integration tests: Controller routes using an ephemeral test DB with migrations (`supertest`).
* **SvelteKit Frontend Tests**:
  * Unit tests: Svelte components, form validation helpers, custom stores (`vitest` + `svelte-testing-library`).
  * End-to-End (E2E) tests: Playwright covering authentication flows (Single Session validation), request submission, administrator assignment, and officer status update workflows.

---

## 8. Deployment Requirements (Hetzner VPS)

* **Infrastructure**: Ubuntu 24.04/22.04 VPS, minimum 2GB RAM / 1 vCPU.
* **Containerization**: Docker & Docker Compose setup containing:
  1. `db`: PostgreSQL container (persistent volume).
  2. `redis`: Redis container for session storage.
  3. `backend`: NestJS application container.
  4. `frontend`: SvelteKit application container (Node adapter).
  5. `nginx-proxy`: Nginx container or host-level Nginx acting as a reverse proxy, SSL termination.
* **Environment Variables & Secrets**: Managed via `.env` files (not committed to VCS) on the VPS:
  * Database credentials (`DATABASE_URL`).
  * Redis config (`REDIS_URL`).
  * Cloudinary credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
  * Mail SMTP configuration (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`).
  * Allowed registration domains (`ALLOWED_DOMAINS`).
* **SSL Certificates**: Auto-renewing Let's Encrypt certificates managed via `certbot`.
