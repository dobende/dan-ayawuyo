<script lang="ts">
  import './layout.css';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';

  let { children } = $props();

  // Toast Notification System
  interface Toast {
    id: number;
    message: string;
    type: 'info' | 'success' | 'warning';
  }

  let toasts = $state<Toast[]>([]);
  let toastId = 0;

  function showToast(message: string, type: 'info' | 'success' | 'warning' = 'info') {
    const id = toastId++;
    toasts = [...toasts, { id, message, type }];
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id);
    }, 4000);
  }

  // Idle Timeout Prompt
  const IDLE_TIMEOUT_MS = 3 * 60 * 1000; // prompt after 3 minutes of no activity
  const SIGNOUT_GRACE_SECONDS = 60; // auto sign-out if the prompt goes unanswered

  let showIdleModal = $state(false);
  let signOutCountdown = $state(SIGNOUT_GRACE_SECONDS);

  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let countdownInterval: ReturnType<typeof setInterval> | undefined;

  function scheduleIdlePrompt() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(openIdlePrompt, IDLE_TIMEOUT_MS);
  }

  function openIdlePrompt() {
    showIdleModal = true;
    signOutCountdown = SIGNOUT_GRACE_SECONDS;
    clearInterval(countdownInterval);
    countdownInterval = setInterval(() => {
      signOutCountdown -= 1;
      if (signOutCountdown <= 0) {
        clearInterval(countdownInterval);
        signOutNow();
      }
    }, 1000);
  }

  async function stayLoggedIn() {
    showIdleModal = false;
    clearInterval(countdownInterval);
    try {
      // Touches the Redis session TTL server-side — without this, a user who
      // is only reading the page (no other requests firing) would still get
      // logged out at the fixed 2h mark even after choosing to stay signed in.
      await fetch('/api/heartbeat');
    } catch {
      // Best-effort — the next real request will re-validate the session anyway.
    }
    scheduleIdlePrompt();
  }

  function signOutNow() {
    showIdleModal = false;
    clearTimeout(idleTimer);
    clearInterval(countdownInterval);
    goto('/logout');
  }

  function handleActivity() {
    // Once the prompt is up, only an explicit button click should dismiss
    // it — otherwise idle mouse drift would silently bypass the question.
    if (showIdleModal) return;
    scheduleIdlePrompt();
  }

  // Subscribe to SSE updates when logged in
  onMount(() => {
    let eventSource: EventSource | null = null;

    $effect(() => {
      const user = $page.data.user;
      if (user && !eventSource) {
        eventSource = new EventSource('/api/events');

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            // Scoped notifications:
            // Officer gets assigned, student gets status change
            if (user.role === 'MAINTENANCE_OFFICER' && data.type === 'REQUEST_ASSIGNED' && data.officerId === user.email) {
              showToast(data.message, 'warning');
            } else if (user.role === 'STUDENT_STAFF' && data.type === 'STATUS_UPDATED') {
              showToast(data.message, 'success');
            } else if (user.role === 'ADMIN') {
              showToast(data.message, 'info');
            }
          } catch (e) {
            console.error('Failed to parse SSE event data:', e);
          }
        };
      }

      return () => {
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
      };
    });

    const activityEvents = ['mousemove', 'keydown', 'mousedown', 'scroll', 'touchstart'];

    $effect(() => {
      const user = $page.data.user;
      if (user) {
        activityEvents.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
        scheduleIdlePrompt();

        return () => {
          activityEvents.forEach((evt) => window.removeEventListener(evt, handleActivity));
          clearTimeout(idleTimer);
          clearInterval(countdownInterval);
          showIdleModal = false;
        };
      }
    });
  });
</script>

<div class="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
  
  <!-- Navigation Header -->
  <header class="sticky top-0 z-50 backdrop-blur-md bg-slate-950/80 border-b border-slate-800/80">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex justify-between items-center">
      <a href="/" class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-lg text-white shadow-lg shadow-cyan-500/20">
          CC
        </div>
        <div>
          <span class="font-extrabold text-xl tracking-tight bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">CampCare</span>
          <span class="text-xs block text-slate-400 font-medium">MIT School of Post Graduate Studies</span>
        </div>
      </a>

      <nav class="flex items-center gap-4">
        {#if $page.data.user}
          <div class="flex items-center gap-3 mr-2">
            <div class="text-right hidden sm:block">
              <div class="font-semibold text-sm text-slate-200">{$page.data.user.name}</div>
              <div class="text-xs text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded inline-block font-bold tracking-wider mt-0.5">{$page.data.user.role}</div>
            </div>
            <div class="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-semibold text-cyan-400">
              {$page.data.user.name[0].toUpperCase()}
            </div>
          </div>
          <a href="/dashboard" class="text-sm font-medium text-slate-300 hover:text-white transition-colors">Dashboard</a>
          <a href="/logout" class="text-sm font-medium px-4 py-2 rounded-lg border border-slate-800 bg-slate-900/50 hover:bg-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all">Sign Out</a>
        {:else}
          <a href="/login" class="text-sm font-medium text-slate-300 hover:text-white transition-colors">Sign In</a>
          <a href="/register" class="text-sm font-medium px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/10 hover:shadow-cyan-500/20 transition-all">Get Started</a>
        {/if}
      </nav>
    </div>
  </header>

  <!-- Main Content Wrapper -->
  <main class="flex-grow flex flex-col">
    {@render children()}
  </main>

  <!-- Toast Notification Overlay -->
  <div class="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-sm pointer-events-none">
    {#each toasts as toast (toast.id)}
      <div 
        class="p-4 rounded-xl border shadow-2xl backdrop-blur-md flex items-center gap-3 pointer-events-auto animate-in fade-in slide-in-from-bottom-5 duration-300
               {toast.type === 'info' ? 'bg-slate-900/95 border-cyan-500/30' : ''}
               {toast.type === 'success' ? 'bg-emerald-950/95 border-emerald-500/30' : ''}
               {toast.type === 'warning' ? 'bg-amber-950/95 border-amber-500/30' : ''}"
      >
        <div class="flex-grow text-sm font-medium">
          {toast.message}
        </div>
      </div>
    {/each}
  </div>

  <!-- Idle Timeout Prompt -->
  {#if showIdleModal}
    <div class="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div class="bg-slate-900 border border-slate-800 max-w-sm w-full rounded-2xl shadow-2xl p-6 relative">
        <h3 class="text-xl font-bold text-white">Are you still there?</h3>
        <p class="text-slate-400 text-sm mt-2">
          You've been inactive for a while. For your security, you'll be signed out
          automatically in <span class="font-bold text-amber-400">{signOutCountdown}s</span> unless you choose to stay signed in.
        </p>

        <div class="flex justify-end gap-2 pt-6">
          <button
            type="button"
            onclick={signOutNow}
            class="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            Sign Out Now
          </button>
          <button
            type="button"
            onclick={stayLoggedIn}
            class="px-5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white cursor-pointer"
          >
            Stay Signed In
          </button>
        </div>
      </div>
    </div>
  {/if}

</div>
