<script lang="ts">
  import { enhance } from '$app/forms';

  let { form } = $props();

  let loading = $state(false);
  let email = $state('');
  let name = $state('');
  let password = $state('');

  let emailError = $derived(
    email && !email.includes('@') ? 'Invalid email format' : ''
  );
  let passwordError = $derived(
    password && password.length < 6 ? 'Password must be at least 6 characters' : ''
  );
  let isValid = $derived(
    email && name && password && !emailError && !passwordError
  );
</script>

<svelte:head>
  <title>Register | CampCare Maintenance Portal</title>
</svelte:head>

<div class="flex-grow flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
  <div class="max-w-md w-full space-y-8 bg-slate-900/40 border border-slate-800/80 p-8 rounded-2xl backdrop-blur-xl shadow-2xl">
    <div>
      <h2 class="mt-2 text-center text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
        Create your account
      </h2>
      <p class="mt-2 text-center text-sm text-slate-400">
        Already have an account?
        <a href="/login" class="font-medium text-cyan-400 hover:text-cyan-300 transition-colors">Sign in here</a>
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
          <label for="name" class="block text-sm font-medium text-slate-300 mb-1.5">Full Name</label>
          <input
            id="name"
            name="name"
            type="text"
            required
            bind:value={name}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            placeholder="John Doe"
          />
        </div>

        <div>
          <label for="email" class="block text-sm font-medium text-slate-300 mb-1.5">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            bind:value={email}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            class:border-red-500={emailError}
            placeholder="student@miva.university"
          />
          {#if emailError}
            <span class="text-xs text-red-400 mt-1 block">{emailError}</span>
          {/if}
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            bind:value={password}
            class="block w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-slate-100 shadow-inner placeholder-slate-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 focus:outline-none transition-all"
            class:border-red-500={passwordError}
            placeholder="••••••••"
          />
          {#if passwordError}
            <span class="text-xs text-red-400 mt-1 block">{passwordError}</span>
          {/if}
        </div>

        <p class="text-[11px] text-slate-400 leading-relaxed">
          New accounts are created as Student / Staff members. Maintenance Officer and
          Administrator access is granted by an existing administrator from the user
          management panel.
        </p>
      </div>

      <div>
        <button
          type="submit"
          disabled={!isValid || loading}
          class="relative w-full py-3.5 px-4 border border-transparent rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/10 hover:shadow-cyan-500/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-cyan-500 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer flex justify-center items-center gap-2"
        >
          {#if loading}
            <div class="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            Creating Account...
          {:else}
            Register Account
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
