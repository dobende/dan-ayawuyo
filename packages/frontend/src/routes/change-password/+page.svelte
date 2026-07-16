<script lang="ts">
  import { enhance } from '$app/forms';

  let { data, form } = $props();

  let loading = $state(false);
  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');

  let mismatch = $derived(
    confirmPassword.length > 0 && newPassword !== confirmPassword ? 'Passwords do not match' : ''
  );
  let tooShort = $derived(
    newPassword.length > 0 && newPassword.length < 6 ? 'Password must be at least 6 characters' : ''
  );
  let isValid = $derived(
    currentPassword && newPassword && confirmPassword && !mismatch && !tooShort
  );
</script>

<svelte:head>
  <title>Change Password | CampCare Maintenance Portal</title>
</svelte:head>

<div class="flex-grow flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
  <div class="max-w-md w-full space-y-8 bg-slate-900/40 border border-slate-800/80 p-8 rounded-2xl backdrop-blur-xl shadow-2xl">
    <div>
      <h2 class="mt-2 text-center text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
        {data.forced ? 'Set a new password' : 'Change your password'}
      </h2>
      <p class="mt-2 text-center text-sm text-slate-400">
        {#if data.forced}
          Your account was created with a temporary default password. You must set a new
          password before continuing.
        {:else}
          Update the password used to sign in to your account.
        {/if}
      </p>
    </div>

    {#if form?.error}
      <div class="p-4 rounded-xl bg-red-950/40 border border-red-500/20 text-red-200 text-sm font-medium">
        {form.error}
      </div>
    {/if}

    <form class="mt-8 space-y-6" method="POST" use:enhance={() => {
      loading = true;
      return async ({ update }) => {
        loading = false;
        update();
      };
    }}>
      <div class="space-y-4">
        <div>
          <label for="currentPassword" class="block text-sm font-medium text-slate-300 mb-1.5">
            {data.forced ? 'Temporary Password' : 'Current Password'}
          </label>
          <input
            id="currentPassword"
            name="currentPassword"
            type="password"
            required
            bind:value={currentPassword}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            placeholder="••••••••"
          />
        </div>

        <div>
          <label for="newPassword" class="block text-sm font-medium text-slate-300 mb-1.5">New Password</label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            required
            bind:value={newPassword}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            class:border-red-500={tooShort}
            placeholder="••••••••"
          />
          {#if tooShort}
            <span class="text-xs text-red-400 mt-1 block">{tooShort}</span>
          {/if}
        </div>

        <div>
          <label for="confirmPassword" class="block text-sm font-medium text-slate-300 mb-1.5">Confirm New Password</label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            bind:value={confirmPassword}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            class:border-red-500={mismatch}
            placeholder="••••••••"
          />
          {#if mismatch}
            <span class="text-xs text-red-400 mt-1 block">{mismatch}</span>
          {/if}
        </div>
      </div>

      <div>
        <button
          type="submit"
          disabled={!isValid || loading}
          class="relative w-full py-3.5 px-4 border border-transparent rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/10 hover:shadow-cyan-500/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-cyan-500 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer flex justify-center items-center gap-2"
        >
          {#if loading}
            <div class="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            Updating...
          {:else}
            Set New Password
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
