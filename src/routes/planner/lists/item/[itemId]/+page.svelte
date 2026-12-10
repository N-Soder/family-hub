<script lang="ts">
	import Item from './Item.svelte';
	import type { PageProps } from './$types';
	// An item on its own page: phones, links from Home, and no-JS posts. From tablet width a
	// tapped item opens beside its list instead (ListsPage, `&item=<id>`).
	let { data, form }: PageProps = $props();
</script>

<div class="narrow">
	<Item {data} form={form ?? null} />
</div>
