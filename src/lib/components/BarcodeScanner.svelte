<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { BrowserMultiFormatReader } from '@zxing/browser';

	let { onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void } =
		$props();

	let videoEl: HTMLVideoElement | undefined = $state(undefined);
	let errorMsg = $state('');
	let controls: { stop: () => void } | undefined;

	async function start() {
		if (!videoEl) return;
		try {
			const reader = new BrowserMultiFormatReader();
			controls = await reader.decodeFromVideoDevice(undefined, videoEl, (result) => {
				if (result) {
					const code = result.getText();
					controls?.stop();
					onDetected(code);
				}
			});
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Could not access camera';
		}
	}

	onMount(start);
	onDestroy(() => controls?.stop());
</script>

<div
	class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-4"
	style="background: rgba(0, 0, 0, 0.85);"
>
	{#if errorMsg}
		<p class="text-sm text-white">{errorMsg}</p>
	{/if}
	<video
		bind:this={videoEl}
		class="max-h-[70vh] w-full max-w-md rounded"
		muted
		playsinline
	></video>
	<button
		onclick={() => {
			controls?.stop();
			onClose();
		}}
		class="rounded px-4 py-2 text-sm font-semibold"
		style="background: var(--color-primary); color: var(--color-surface);"
	>
		Cancel
	</button>
</div>
