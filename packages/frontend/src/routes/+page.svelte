<script lang="ts">
  import { page } from '$app/stores';
  import Send from 'lucide-svelte/icons/send';
  import UserCog from 'lucide-svelte/icons/user-cog';
  import CircleCheckBig from 'lucide-svelte/icons/circle-check-big';
  import Users from 'lucide-svelte/icons/users';
  import Wrench from 'lucide-svelte/icons/wrench';
  import ShieldCheck from 'lucide-svelte/icons/shield-check';

  let user = $derived($page.data.user);

  const steps = [
    {
      icon: Send,
      title: 'Submit a Request',
      description: 'Pick a category, describe the issue, and attach a photo if it helps.',
    },
    {
      icon: UserCog,
      title: 'Get Assigned',
      description: 'An administrator routes it to the right maintenance officer.',
    },
    {
      icon: CircleCheckBig,
      title: 'Track to Completion',
      description: 'Watch the status update live, from pending to resolved.',
    },
  ];

  const roles = [
    {
      icon: Users,
      title: 'Student / Staff',
      description: 'Submit maintenance requests, track their progress in real time, and get notified at every step.',
    },
    {
      icon: Wrench,
      title: 'Maintenance Officer',
      description: 'See assigned jobs, update progress, and log completion notes as work gets done.',
    },
    {
      icon: ShieldCheck,
      title: 'Administrator',
      description: 'Assign tasks, manage user accounts, monitor performance, and export reports.',
    },
  ];

  const categories = [
    'Faulty Electricity',
    'Damaged Furniture',
    'Leaking Pipes',
    'Internet Problems',
    'Classroom Equipment Issues',
    'Hostel Maintenance',
  ];
</script>

<svelte:head>
  <title>CampCare | University Maintenance Portal</title>
</svelte:head>

<div class="flex-grow flex flex-col">
  <!-- Hero -->
  <section class="relative overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32 text-center">
      <span class="inline-block text-xs font-bold tracking-widest uppercase text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 rounded-full px-3 py-1 mb-6">
        University Maintenance Portal
      </span>

      <h1 class="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
        Report it. Track it.
        <span class="block bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">Get it fixed.</span>
      </h1>

      <p class="mt-6 text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
        CampCare replaces phone calls, paper forms, and lost WhatsApp messages with a single
        place to submit, assign, and track maintenance requests across campus — from a leaking
        pipe in the hostel to a broken projector in class.
      </p>

      <div class="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
        {#if user}
          <a
            href="/dashboard"
            class="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30 transition-all"
          >
            Go to Dashboard
          </a>
        {:else}
          <a
            href="/register"
            class="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30 transition-all"
          >
            Get Started
          </a>
          <a
            href="/login"
            class="w-full sm:w-auto px-8 py-3.5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-800 hover:border-slate-700 text-slate-200 font-semibold transition-all"
          >
            Sign In
          </a>
        {/if}
      </div>
    </div>
  </section>

  <!-- How It Works -->
  <section class="py-20 sm:py-24 border-t border-slate-800/80">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="text-center mb-14">
        <h2 class="text-sm font-bold tracking-widest uppercase text-cyan-400">How It Works</h2>
        <p class="mt-2 text-3xl font-extrabold text-white">Three steps from problem to resolved</p>
      </div>

      <div class="grid sm:grid-cols-3 gap-6">
        {#each steps as step, i}
          <div class="relative bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm">
            <div class="w-11 h-11 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 mb-5">
              <step.icon class="w-5 h-5 text-white" strokeWidth={2.25} />
            </div>
            <span class="absolute top-6 right-6 text-4xl font-extrabold text-slate-800">{i + 1}</span>
            <h3 class="text-lg font-bold text-white">{step.title}</h3>
            <p class="mt-2 text-sm text-slate-400 leading-relaxed">{step.description}</p>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <!-- Roles -->
  <section class="py-20 sm:py-24 border-t border-slate-800/80 bg-slate-900/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="text-center mb-14">
        <h2 class="text-sm font-bold tracking-widest uppercase text-cyan-400">For Everyone on Campus</h2>
        <p class="mt-2 text-3xl font-extrabold text-white">One portal, built for every role</p>
      </div>

      <div class="grid sm:grid-cols-3 gap-6">
        {#each roles as role}
          <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm text-center">
            <div class="w-12 h-12 mx-auto rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-5">
              <role.icon class="w-5 h-5 text-cyan-400" strokeWidth={2.25} />
            </div>
            <h3 class="text-lg font-bold text-white">{role.title}</h3>
            <p class="mt-2 text-sm text-slate-400 leading-relaxed">{role.description}</p>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <!-- Categories -->
  <section class="py-20 sm:py-24 border-t border-slate-800/80">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
      <h2 class="text-sm font-bold tracking-widest uppercase text-cyan-400">What You Can Report</h2>
      <p class="mt-2 text-3xl font-extrabold text-white mb-10">Every category of campus maintenance</p>

      <div class="flex flex-wrap justify-center gap-3">
        {#each categories as category}
          <span class="text-sm font-semibold px-4 py-2 rounded-full border border-slate-800 bg-slate-900/60 text-slate-300">
            {category}
          </span>
        {/each}
      </div>
    </div>
  </section>

  <!-- Closing CTA -->
  {#if !user}
    <section class="py-20 border-t border-slate-800/80 bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 class="text-3xl font-extrabold text-white">Ready to stop chasing repairs by phone?</h2>
        <p class="mt-3 text-slate-400">Create your account and submit your first request in under a minute.</p>
        <a
          href="/register"
          class="mt-8 inline-block px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30 transition-all"
        >
          Get Started
        </a>
      </div>
    </section>
  {/if}

  <!-- Footer -->
  <footer class="border-t border-slate-800/80 py-10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-xs text-white">
          CC
        </div>
        <div class="text-sm">
          <span class="font-bold text-slate-200">CampCare</span>
          <span class="text-slate-500"> · MIT School of Post Graduate Studies</span>
        </div>
      </div>
      <p class="text-xs text-slate-500">&copy; {new Date().getFullYear()} CampCare. All rights reserved.</p>
    </div>
  </footer>
</div>
