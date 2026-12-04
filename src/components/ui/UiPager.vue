<template><nav class="ui-pager" aria-label="分页"><span>{{ total === null ? '未提供全量总数' : '共 '+total+' 条' }}<template v-if="total !== null"> · {{ size }} 条/页</template></span><div><button class="btn btn-square" aria-label="上一页" :disabled="page<=1 || busy" @click="$emit('change',page-1)"><UiIcon class="rotate-180" name="chevron" :size="17"/></button><span class="page-indicator">{{ page }}<template v-if="total !== null"> / {{ Math.max(1,Math.ceil(total/size)) }}</template></span><button class="btn btn-square" aria-label="下一页" :disabled="busy || (total === null ? !hasNext : page*size>=total)" @click="$emit('change',page+1)"><UiIcon name="chevron" :size="17"/></button></div>
  <form v-if="jump" class="page-jump" @submit.prevent="jumpToPage">
    <input v-model.number="target" type="number" inputmode="numeric" placeholder="页码" aria-label="跳转页码" min="1" :max="pageLimit" step="1" required :disabled="busy"/>
    <button class="btn" type="submit" :disabled="busy">跳转</button>
  </form>
</nav></template>
<script>
import UiIcon from './UiIcon.vue'
export default {
  name:'UiPager',components:{UiIcon},emits:['change'],
  props:{page:{type:Number,default:1},size:{type:Number,default:20},total:{type:Number,default:null},hasNext:Boolean,busy:Boolean,jump:Boolean},
  data:()=>({target:''}),
  computed:{pageLimit(){return this.total===null?Math.floor(Number.MAX_SAFE_INTEGER/this.size):Math.max(1,Math.ceil(this.total/this.size))}},
  methods:{jumpToPage(){
    const page=this.target
    if(!Number.isSafeInteger(page)||page<1||page>this.pageLimit)return
    this.target=''
    if(page!==this.page)this.$emit('change',page)
  }}
}
</script>

<style scoped>
.ui-pager:has(.page-jump) { flex-wrap: wrap; }
.page-jump { display: flex; align-items: center; gap: 6px; }
.page-jump input { width: 5rem; min-height: 34px; font-size: 12px; }
.page-jump .btn { min-height: 34px; padding-inline: 9px; }
</style>
