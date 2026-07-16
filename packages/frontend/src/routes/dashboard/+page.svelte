<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';

  let { data, form } = $props();

  let activeTab = $state('requests'); // For admin: 'requests' | 'users' | 'analytics'
  let isCreateModalOpen = $state(false);
  let selectedRequest = $state<any>(null); // For request details modal
  let isAssignModalOpen = $state(false);
  let isStatusModalOpen = $state(false);
  let isCreateUserModalOpen = $state(false);
  let isSubmittingRequest = $state(false);
  let isSubmittingAssign = $state(false);
  let isSubmittingStatus = $state(false);
  let isSubmittingCreateUser = $state(false);
  let isSubmittingRole = $state(false);
  let deletingUserId = $state<string | null>(null);

  // Form bindings
  let selectedOfficerId = $state('');
  let selectedStatus = $state('');
  let statusComments = $state('');
  let newUserRole = $state('STUDENT_STAFF');

  // Evidence upload — uploaded to Cloudinary as soon as it's picked, ahead
  // of ticket submission, so a flaky upload can be retried on its own.
  type EvidenceStatus = 'idle' | 'uploading' | 'success' | 'error';
  let evidenceStatus = $state<EvidenceStatus>('idle');
  let evidenceFile = $state<File | null>(null);
  let evidenceResult = $state<{ fileUrl: string; cloudinaryPublicId: string; fileType: string } | null>(null);
  let evidenceError = $state('');
  let evidenceInputEl = $state<HTMLInputElement | undefined>(undefined);

  async function uploadEvidence(file: File) {
    evidenceFile = file;
    evidenceStatus = 'uploading';
    evidenceError = '';

    try {
      const body = new FormData();
      body.append('evidence', file, file.name);
      const res = await fetch('/api/upload-evidence', { method: 'POST', body });
      const data = await res.json();

      if (!res.ok) {
        evidenceStatus = 'error';
        evidenceError = data.error || 'Upload failed';
        return;
      }

      evidenceResult = data;
      evidenceStatus = 'success';
    } catch {
      evidenceStatus = 'error';
      evidenceError = 'Could not reach the server. Check your connection and try again.';
    }
  }

  function handleEvidenceSelect(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (file) uploadEvidence(file);
  }

  function retryEvidenceUpload() {
    if (evidenceFile) uploadEvidence(evidenceFile);
  }

  function removeEvidence() {
    evidenceFile = null;
    evidenceResult = null;
    evidenceStatus = 'idle';
    evidenceError = '';
    if (evidenceInputEl) evidenceInputEl.value = '';
  }

  // Svelte 5 state variables for reactive updates
  let currentRequests = $derived(data.requests || []);
  let currentUser = $derived($page.data.user);

  function getStatusStyle(status: string) {
    switch (status) {
      case 'PENDING':
        return 'border-orange-500/30 text-orange-400 bg-orange-500/5';
      case 'ASSIGNED':
        return 'border-blue-500/30 text-blue-400 bg-blue-500/5';
      case 'IN_PROGRESS':
        return 'border-indigo-500/30 text-indigo-400 bg-indigo-500/5';
      case 'COMPLETED':
        return 'border-emerald-500/30 text-emerald-400 bg-emerald-500/5';
      case 'REJECTED':
        return 'border-rose-500/30 text-rose-400 bg-rose-500/5';
      default:
        return 'border-slate-800 text-slate-400 bg-slate-900';
    }
  }

  function getPriorityStyle(priority: string) {
    switch (priority) {
      case 'HIGH':
        return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
      case 'MEDIUM':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      default:
        return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
    }
  }
</script>

<svelte:head>
  <title>Dashboard | CampCare</title>
</svelte:head>

<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-grow w-full flex flex-col gap-8 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
  
  <!-- Dashboard Top Panel -->
  <div class="flex flex-col md:flex-row md:justify-between md:items-center gap-4 bg-slate-900/20 border border-slate-800/80 p-6 rounded-2xl backdrop-blur-xl">
    <div>
      <h1 class="text-3xl font-extrabold text-white tracking-tight">
        Welcome back, <span class="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">{currentUser?.name}</span>
      </h1>
      <p class="text-slate-400 text-sm mt-1">Here is the overview of the university maintenance requests.</p>
    </div>
    
    <div class="flex items-center gap-3">
      {#if currentUser?.role === 'STUDENT_STAFF'}
        <button 
          onclick={() => isCreateModalOpen = true}
          class="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/15 transition-all cursor-pointer"
        >
          Submit Request
        </button>
      {/if}

      {#if currentUser?.role === 'ADMIN'}
        <a 
          href="/dashboard/export/pdf" 
          class="px-4 py-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 text-sm font-semibold transition-all"
        >
          Export PDF
        </a>
        <a 
          href="/dashboard/export/csv" 
          class="px-4 py-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 text-sm font-semibold transition-all"
        >
          Export CSV
        </a>
      {/if}
    </div>
  </div>

  <!-- Action Error Banner -->
  {#if form?.error}
    <div class="p-4 rounded-xl bg-red-950/40 border border-red-500/20 text-red-200 text-sm font-medium">
      {form.error}
    </div>
  {/if}

  <!-- Action Success Banner -->
  {#if form?.message}
    <div class="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/20 text-emerald-200 text-sm font-medium">
      {form.message}
    </div>
  {/if}

  <!-- Admin Analytics Cards -->
  {#if currentUser?.role === 'ADMIN' && data.metrics}
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
      <div class="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl backdrop-blur-sm shadow-xl">
        <span class="text-xs font-bold text-slate-400 tracking-wider block uppercase">Total Requests</span>
        <span class="text-3xl font-extrabold text-white mt-2 block">{data.metrics.totalRequests}</span>
      </div>
      <div class="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl backdrop-blur-sm shadow-xl">
        <span class="text-xs font-bold text-slate-400 tracking-wider block uppercase">Pending Review</span>
        <span class="text-3xl font-extrabold text-orange-400 mt-2 block">{data.metrics.statusCounts?.PENDING || 0}</span>
      </div>
      <div class="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl backdrop-blur-sm shadow-xl">
        <span class="text-xs font-bold text-slate-400 tracking-wider block uppercase">In Progress</span>
        <span class="text-3xl font-extrabold text-indigo-400 mt-2 block">{data.metrics.statusCounts?.IN_PROGRESS || 0}</span>
      </div>
      <div class="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl backdrop-blur-sm shadow-xl">
        <span class="text-xs font-bold text-slate-400 tracking-wider block uppercase">Completed</span>
        <span class="text-3xl font-extrabold text-emerald-400 mt-2 block">{data.metrics.statusCounts?.COMPLETED || 0}</span>
      </div>
      <div class="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl backdrop-blur-sm shadow-xl col-span-2 lg:col-span-1">
        <span class="text-xs font-bold text-slate-400 tracking-wider block uppercase">Avg Resolution</span>
        <span class="text-2xl font-extrabold text-cyan-400 mt-2.5 block">{data.metrics.avgResolutionTimeHours} Hrs</span>
      </div>
    </div>
  {/if}

  <!-- Admin Tab Selection -->
  {#if currentUser?.role === 'ADMIN'}
    <div class="flex gap-2 border-b border-slate-800 p-1">
      <button 
        onclick={() => activeTab = 'requests'}
        class="px-5 py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer"
        class:bg-slate-800={activeTab === 'requests'}
        class:text-white={activeTab === 'requests'}
        class:text-slate-400={activeTab !== 'requests'}
      >
        Maintenance Requests
      </button>
      <button 
        onclick={() => activeTab = 'users'}
        class="px-5 py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer"
        class:bg-slate-800={activeTab === 'users'}
        class:text-white={activeTab === 'users'}
        class:text-slate-400={activeTab !== 'users'}
      >
        User Accounts
      </button>
    </div>
  {/if}

  <!-- Content Section -->
  {#if activeTab === 'requests'}
    <!-- Requests Overview -->
    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl backdrop-blur-md overflow-hidden shadow-2xl">
      <div class="px-6 py-5 border-b border-slate-800 flex justify-between items-center">
        <h3 class="text-lg font-bold text-white">Requests Log</h3>
        <span class="text-xs text-slate-400 font-semibold">{currentRequests.length} tickets found</span>
      </div>

      <div class="divide-y divide-slate-800/60 max-h-[600px] overflow-y-auto">
        {#if currentRequests.length === 0}
          <div class="p-12 text-center text-slate-500">
            No maintenance requests found.
          </div>
        {:else}
          {#each currentRequests as req (req.id)}
            <div class="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-900/20 transition-all">
              <div class="space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-semibold px-2 py-0.5 rounded border border-slate-700 bg-slate-800 text-slate-300">
                    {req.category.name}
                  </span>
                  <span class="text-xs font-semibold px-2 py-0.5 rounded border {getPriorityStyle(req.priority)}">
                    {req.priority}
                  </span>
                  <span class="text-xs font-bold tracking-wider px-2 py-0.5 rounded-full border {getStatusStyle(req.status)}">
                    {req.status}
                  </span>
                </div>
                <h4 class="text-base font-bold text-white">{req.title}</h4>
                <p class="text-slate-400 text-sm line-clamp-2 leading-relaxed">{req.description}</p>
                
                <div class="flex gap-4 text-xs text-slate-500 mt-2 font-medium">
                  <span>Reporter: {req.studentStaff.name}</span>
                  <span>Date: {new Date(req.createdAt).toLocaleDateString()}</span>
                  {#if req.assignments?.[0]}
                    <span class="text-cyan-400">Assigned: {req.assignments[0].maintenanceOfficer.name}</span>
                  {/if}
                </div>
              </div>

              <div class="flex items-center gap-2 self-start md:self-center">
                <button 
                  onclick={() => selectedRequest = req}
                  class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all cursor-pointer"
                >
                  View Details
                </button>

                {#if currentUser?.role === 'ADMIN' && req.status === 'PENDING'}
                  <button 
                    onclick={() => {
                      selectedRequest = req;
                      isAssignModalOpen = true;
                    }}
                    class="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/10 transition-all cursor-pointer"
                  >
                    Assign Task
                  </button>
                {/if}

                {#if (currentUser?.role === 'MAINTENANCE_OFFICER' || currentUser?.role === 'ADMIN') && req.status !== 'COMPLETED' && req.status !== 'REJECTED' && req.status !== 'PENDING'}
                  <button 
                    onclick={() => {
                      selectedRequest = req;
                      selectedStatus = req.status;
                      statusComments = '';
                      isStatusModalOpen = true;
                    }}
                    class="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/10 transition-all cursor-pointer"
                  >
                    Update Progress
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  {:else if activeTab === 'users' && currentUser?.role === 'ADMIN'}
    <!-- Users Management Board -->
    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl backdrop-blur-md overflow-hidden shadow-2xl">
      <div class="px-6 py-5 border-b border-slate-800 flex justify-between items-center">
        <h3 class="text-lg font-bold text-white">Registered Users</h3>
        <button
          onclick={() => isCreateUserModalOpen = true}
          class="px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-md shadow-cyan-600/10 transition-all cursor-pointer"
        >
          Create User
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/20 text-slate-400 text-xs font-bold uppercase tracking-wider">
              <th class="p-4 pl-6">Name</th>
              <th class="p-4">Email</th>
              <th class="p-4">Status</th>
              <th class="p-4">Role</th>
              <th class="p-4 text-right pr-6">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/40">
            {#each data.users as u (u.id)}
              <tr class="hover:bg-slate-900/10 text-sm">
                <td class="p-4 pl-6 font-bold text-white">{u.name}</td>
                <td class="p-4 text-slate-300">{u.email}</td>
                <td class="p-4">
                  {#if u.mustChangePassword}
                    <span class="text-xs font-semibold px-2 py-0.5 rounded-full border border-amber-500/30 text-amber-400 bg-amber-500/5">
                      Pending first login
                    </span>
                  {:else}
                    <span class="text-xs font-semibold px-2 py-0.5 rounded-full border border-emerald-500/30 text-emerald-400 bg-emerald-500/5">
                      Active
                    </span>
                  {/if}
                </td>
                <td class="p-4">
                  <form
                    method="POST"
                    action="?/updateUserRole"
                    use:enhance={() => {
                      isSubmittingRole = true;
                      return async ({ update }) => {
                        await update();
                        isSubmittingRole = false;
                      };
                    }}
                    class="inline-block"
                  >
                    <input type="hidden" name="userId" value={u.id} />
                    <select
                      name="role"
                      value={u.role}
                      disabled={u.id === currentUser.id || isSubmittingRole || deletingUserId !== null}
                      onchange={(e) => e.currentTarget.form?.requestSubmit()}
                      class="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-cyan-500 transition-all disabled:opacity-50"
                    >
                      <option value="STUDENT_STAFF">STUDENT_STAFF</option>
                      <option value="MAINTENANCE_OFFICER">MAINTENANCE_OFFICER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </form>
                </td>
                <td class="p-4 text-right pr-6">
                  {#if u.id !== currentUser.id}
                    <form
                      method="POST"
                      action="?/deleteUser"
                      use:enhance={() => {
                        deletingUserId = u.id;
                        return async ({ update }) => {
                          await update();
                          deletingUserId = null;
                        };
                      }}
                      class="inline-block"
                    >
                      <input type="hidden" name="userId" value={u.id} />
                      <button
                        type="submit"
                        disabled={deletingUserId !== null || isSubmittingRole}
                        class="text-rose-500 hover:text-rose-400 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        onclick={() => confirm('Are you sure you want to delete this user?')}
                      >
                        {deletingUserId === u.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </form>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}

  <!-- Modals Section -->

  <!-- 1. Submit Request Modal -->
  {#if isCreateModalOpen}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-lg w-full rounded-2xl shadow-2xl p-6 relative">
        <h3 class="text-xl font-bold text-white">Submit Maintenance Request</h3>
        <p class="text-slate-400 text-xs mt-1">Please provide clear information regarding the defect.</p>

        <form
          method="POST"
          action="?/createRequest"
          use:enhance={() => {
            isSubmittingRequest = true;
            return async ({ update }) => {
              await update();
              isSubmittingRequest = false;
              isCreateModalOpen = false;
              removeEvidence();
            };
          }}
          class="mt-6 space-y-4"
        >
          <div>
            <label for="req-title" class="block text-xs font-semibold text-slate-300 mb-1.5">Request Title</label>
            <input 
              id="req-title"
              name="title" 
              type="text" 
              required 
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500" 
              placeholder="e.g., Burst water pipe in toilet"
            />
          </div>

          <div>
            <label for="req-cat" class="block text-xs font-semibold text-slate-300 mb-1.5">Category</label>
            <select 
              id="req-cat"
              name="categoryId" 
              required 
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
            >
              {#each data.categories as cat}
                <option value={cat.id}>{cat.name}</option>
              {/each}
            </select>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="req-priority" class="block text-xs font-semibold text-slate-300 mb-1.5">Priority</label>
              <select 
                id="req-priority"
                name="priority" 
                required 
                class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
              </select>
            </div>

            <div>
              <label for="req-evidence" class="block text-xs font-semibold text-slate-300 mb-1.5">Upload Evidence</label>

              {#if evidenceStatus === 'success' && evidenceResult}
                <div class="flex items-center justify-between gap-2 rounded-xl bg-emerald-950/30 border border-emerald-500/20 px-3 py-2">
                  <span class="text-xs font-medium text-emerald-300 truncate flex items-center gap-1.5">
                    <span>✓</span>
                    <span class="truncate">{evidenceFile?.name}</span>
                  </span>
                  <button
                    type="button"
                    onclick={removeEvidence}
                    class="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              {:else if evidenceStatus === 'uploading'}
                <div class="flex items-center gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5">
                  <span class="w-3.5 h-3.5 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin shrink-0"></span>
                  <span class="text-xs text-slate-400 truncate">Uploading {evidenceFile?.name}...</span>
                </div>
              {:else}
                <input
                  id="req-evidence"
                  bind:this={evidenceInputEl}
                  type="file"
                  accept="image/*"
                  onchange={handleEvidenceSelect}
                  class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-xs text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-300 file:cursor-pointer"
                />
              {/if}

              {#if evidenceStatus === 'error'}
                <div class="mt-1.5 flex items-center justify-between gap-2">
                  <span class="text-xs text-red-400">{evidenceError}</span>
                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onclick={retryEvidenceUpload}
                      class="text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onclick={removeEvidence}
                      class="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              {/if}

              {#if evidenceResult}
                <input type="hidden" name="fileUrl" value={evidenceResult.fileUrl} />
                <input type="hidden" name="cloudinaryPublicId" value={evidenceResult.cloudinaryPublicId} />
                <input type="hidden" name="fileType" value={evidenceResult.fileType} />
              {/if}
            </div>
          </div>

          <div>
            <label for="req-desc" class="block text-xs font-semibold text-slate-300 mb-1.5">Description</label>
            <textarea 
              id="req-desc"
              name="description" 
              required 
              rows="4" 
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500" 
              placeholder="Provide exact location (e.g. Block C, room 204) and what needs to be repaired..."
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-slate-800">
            <button
              type="button"
              disabled={isSubmittingRequest}
              onclick={() => {
                isCreateModalOpen = false;
                removeEvidence();
              }}
              class="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingRequest || evidenceStatus === 'uploading'}
              class="px-5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-all flex items-center gap-2"
            >
              {#if isSubmittingRequest}
                <span class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Submitting Ticket...
              {:else}
                Create Ticket
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  <!-- 2. Request Details Modal -->
  {#if selectedRequest && !isAssignModalOpen && !isStatusModalOpen}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-2xl w-full rounded-2xl shadow-2xl p-6 relative max-h-[85vh] overflow-y-auto">
        <button 
          onclick={() => selectedRequest = null} 
          class="absolute top-4 right-4 text-slate-500 hover:text-white font-bold"
        >
          ✕
        </button>

        <div class="space-y-4">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold tracking-wider px-2 py-0.5 rounded-full border {getStatusStyle(selectedRequest.status)}">
              {selectedRequest.status}
            </span>
            <span class="text-xs font-semibold px-2 py-0.5 rounded border {getPriorityStyle(selectedRequest.priority)}">
              {selectedRequest.priority} Priority
            </span>
          </div>

          <h3 class="text-2xl font-extrabold text-white">{selectedRequest.title}</h3>
          
          <div class="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400 bg-slate-950/40 border border-slate-800/80 p-3 rounded-xl">
            <div><span class="text-slate-500">Category:</span> <span class="font-semibold text-white">{selectedRequest.category.name}</span></div>
            <div><span class="text-slate-500">Submitted:</span> <span class="font-semibold text-white">{new Date(selectedRequest.createdAt).toLocaleString()}</span></div>
            <div><span class="text-slate-500">Reporter:</span> <span class="font-semibold text-white">{selectedRequest.studentStaff.name} ({selectedRequest.studentStaff.email})</span></div>
          </div>

          <div>
            <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Issue Description</h4>
            <p class="text-slate-300 text-sm leading-relaxed bg-slate-950/30 p-4 rounded-xl border border-slate-800">{selectedRequest.description}</p>
          </div>

          <!-- Evidence Images -->
          {#if selectedRequest.attachments && selectedRequest.attachments.length > 0}
            <div>
              <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Evidence Attachment</h4>
              <div class="grid grid-cols-1 gap-2">
                {#each selectedRequest.attachments as file}
                  <a href={file.fileUrl} target="_blank" class="block border border-slate-800 p-2 rounded-xl bg-slate-950/20 hover:bg-slate-950/50 transition-all">
                    <img 
                      src={file.fileUrl} 
                      alt="Defect Evidence" 
                      class="max-h-[300px] w-auto object-contain rounded-lg mx-auto"
                    />
                  </a>
                {/each}
              </div>
            </div>
          {/if}

          <!-- Timeline Logs -->
          {#if selectedRequest.statusLogs && selectedRequest.statusLogs.length > 0}
            <div>
              <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Status Timeline</h4>
              <div class="space-y-4 border-l-2 border-slate-800 pl-4 ml-2">
                {#each selectedRequest.statusLogs as log}
                  <div class="relative">
                    <span class="absolute -left-[22px] top-1.5 w-2 h-2 rounded-full bg-slate-700"></span>
                    <div class="text-xs text-slate-500 font-semibold">{new Date(log.createdAt).toLocaleString()}</div>
                    <div class="text-sm font-semibold text-slate-200 mt-0.5">
                      Status transitioned from <span class="text-slate-400">{log.previousStatus}</span> to <span class="text-cyan-400">{log.newStatus}</span>
                    </div>
                    <div class="text-xs text-slate-400 mt-0.5">By {log.updatedBy.name} ({log.updatedBy.role})</div>
                    {#if log.comments}
                      <div class="text-xs text-slate-300 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800 mt-1.5">
                        {log.comments}
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  <!-- 3. Admin Task Assignment Modal -->
  {#if isAssignModalOpen && selectedRequest}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-md w-full rounded-2xl shadow-2xl p-6 relative">
        <h3 class="text-xl font-bold text-white">Assign Task</h3>
        <p class="text-slate-400 text-xs mt-1">Assign request: <b>{selectedRequest.title}</b></p>

        <form
          method="POST"
          action="?/assignRequest"
          use:enhance={() => {
            isSubmittingAssign = true;
            return async ({ update }) => {
              await update();
              isSubmittingAssign = false;
              isAssignModalOpen = false;
              selectedRequest = null;
            };
          }}
          class="mt-6 space-y-4"
        >
          <input type="hidden" name="requestId" value={selectedRequest.id} />

          <div>
            <label for="select-officer" class="block text-xs font-semibold text-slate-300 mb-1.5">Select Maintenance Officer</label>
            <select
              id="select-officer"
              name="officerId"
              bind:value={selectedOfficerId}
              disabled={isSubmittingAssign}
              required
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 cursor-pointer disabled:opacity-50"
            >
              <option value="">-- Choose Officer --</option>
              {#each data.officers as off}
                <option value={off.id}>{off.name} ({off.email})</option>
              {/each}
            </select>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-slate-800">
            <button
              type="button"
              disabled={isSubmittingAssign}
              onclick={() => {
                isAssignModalOpen = false;
                selectedRequest = null;
              }}
              class="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedOfficerId || isSubmittingAssign}
              class="px-5 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer flex items-center gap-2"
            >
              {#if isSubmittingAssign}
                <span class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Assigning...
              {:else}
                Assign Officer
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  <!-- 4. Update Progress Modal -->
  {#if isStatusModalOpen && selectedRequest}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-md w-full rounded-2xl shadow-2xl p-6 relative">
        <h3 class="text-xl font-bold text-white">Update Job Status</h3>
        <p class="text-slate-400 text-xs mt-1">Ticket: <b>{selectedRequest.title}</b></p>

        <form
          method="POST"
          action="?/updateStatus"
          use:enhance={() => {
            isSubmittingStatus = true;
            return async ({ update }) => {
              await update();
              isSubmittingStatus = false;
              isStatusModalOpen = false;
              selectedRequest = null;
            };
          }}
          class="mt-6 space-y-4"
        >
          <input type="hidden" name="requestId" value={selectedRequest.id} />

          <div>
            <label for="select-status" class="block text-xs font-semibold text-slate-300 mb-1.5">New Status</label>
            <select
              id="select-status"
              name="status"
              bind:value={selectedStatus}
              disabled={isSubmittingStatus}
              required
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 cursor-pointer disabled:opacity-50"
            >
              <option value="ASSIGNED">ASSIGNED (Received)</option>
              <option value="IN_PROGRESS">IN_PROGRESS (Started)</option>
              <option value="COMPLETED">COMPLETED (Repaired)</option>
              <option value="REJECTED">REJECTED (Cannot Repair)</option>
            </select>
          </div>

          <div>
            <label for="status-comments" class="block text-xs font-semibold text-slate-300 mb-1.5">Status Comments</label>
            <textarea
              id="status-comments"
              name="comments"
              bind:value={statusComments}
              disabled={isSubmittingStatus}
              required
              rows="3"
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              placeholder="e.g., Replaced the leaking valve in the bathroom."
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-slate-800">
            <button
              type="button"
              disabled={isSubmittingStatus}
              onclick={() => {
                isStatusModalOpen = false;
                selectedRequest = null;
              }}
              class="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!statusComments || isSubmittingStatus}
              class="px-5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer flex items-center gap-2"
            >
              {#if isSubmittingStatus}
                <span class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Updating...
              {:else}
                Update Status
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  <!-- 5. Admin Create User Modal -->
  {#if isCreateUserModalOpen}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-md w-full rounded-2xl shadow-2xl p-6 relative">
        <h3 class="text-xl font-bold text-white">Create User</h3>
        <p class="text-slate-400 text-xs mt-1">
          The account is created with a default password. The user must set their own
          password on first login.
        </p>

        <form
          method="POST"
          action="?/createUser"
          use:enhance={() => {
            isSubmittingCreateUser = true;
            return async ({ update }) => {
              await update();
              isSubmittingCreateUser = false;
              isCreateUserModalOpen = false;
              newUserRole = 'STUDENT_STAFF';
            };
          }}
          class="mt-6 space-y-4"
        >
          <div>
            <label for="new-user-name" class="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
            <input
              id="new-user-name"
              name="name"
              type="text"
              required
              disabled={isSubmittingCreateUser}
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              placeholder="Jane Doe"
            />
          </div>

          <div>
            <label for="new-user-email" class="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
            <input
              id="new-user-email"
              name="email"
              type="email"
              required
              disabled={isSubmittingCreateUser}
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              placeholder="officer@miva.university"
            />
          </div>

          <div>
            <label for="new-user-role" class="block text-xs font-semibold text-slate-300 mb-1.5">Role</label>
            <select
              id="new-user-role"
              name="role"
              bind:value={newUserRole}
              disabled={isSubmittingCreateUser}
              required
              class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 cursor-pointer disabled:opacity-50"
            >
              <option value="STUDENT_STAFF">Student / Staff</option>
              <option value="MAINTENANCE_OFFICER">Maintenance Officer</option>
              <option value="ADMIN">Administrator</option>
            </select>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-slate-800">
            <button
              type="button"
              disabled={isSubmittingCreateUser}
              onclick={() => isCreateUserModalOpen = false}
              class="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingCreateUser}
              class="px-5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white cursor-pointer disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2"
            >
              {#if isSubmittingCreateUser}
                <span class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Creating...
              {:else}
                Create User
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}

</div>
