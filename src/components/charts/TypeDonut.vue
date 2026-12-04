<template><div class="donut-layout"><div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label="消息类型分布"><title>消息类型分布，共 {{ total }} 条样本</title><circle cx="60" cy="60" r="48" fill="none" stroke="var(--line)" stroke-width="13"/><circle v-for="item in segments" :key="item.type" cx="60" cy="60" r="48" fill="none" :stroke="colorFor(item.type)" stroke-width="13" :stroke-dasharray="`${item.length} ${circumference-item.length}`" :stroke-dashoffset="-item.offset"><title>{{ item.label }}：{{ item.value }} 条</title></circle></svg><div class="donut-center"><strong>{{ total.toLocaleString() }}</strong><small>样本消息</small></div></div><div class="donut-legend"><div v-for="item in items" :key="item.type"><span class="legend-dot" :style="{background:colorFor(item.type)}"/><span>{{ item.label }}</span><strong>{{ total?Math.round(item.value/total*100):0 }}%</strong></div></div></div></template>
<script>
const chartColors = new Map([
  ['text', 'var(--accent)'], ['image', 'var(--chart-image)'], ['video', 'var(--chart-video)'],
  ['voice', 'var(--blue)'], ['file', 'var(--positive)'],
])
export default {name:'TypeDonut',props:{items:{type:Array,default:()=>[]}},data(){return {circumference:2*Math.PI*48}},methods:{colorFor(type){return chartColors.get(type) ?? 'var(--muted)'}},computed:{total(){return this.items.reduce((n,i)=>n+i.value,0)},segments(){let offset=0;return this.items.map(item=>{const length=this.total?item.value/this.total*this.circumference:0;const result={...item,length,offset};offset+=length;return result})}}}
</script>
