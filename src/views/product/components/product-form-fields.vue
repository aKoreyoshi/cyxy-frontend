<template>
  <!--
    产品表单字段区（纯字段，不含 el-form 外壳）
    新增页 views/product/form 与 详情页 views/product/detail 的编辑态共用这一份，
    保证「新增能看到什么字段，编辑就能改什么字段」，不会出现两边漂移。
    用法：父组件外面包 <el-form ref="formRef" :model="form" :rules="rules">
  -->
  <div class="product-form-fields" :class="[`product-form-fields--${mode}`]">
    <!-- ============ 分组 01：基础信息 ============ -->
    <el-row v-if="showBase" :gutter="0" class="form-section">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">01</span>
          <h3 class="form-section__title">基础信息与产品规格</h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品 SKU" prop="product_sku">
          <el-input
            v-model="form.product_sku"
            placeholder="如：CWD261028001LG"
            clearable
            @input="handleSkuInput"
          />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="款号 / 分组前缀">
          <el-input
            v-model="form.spu_code"
            placeholder="同款多变体共用前缀（如 CWD261028001），自动提取，可手改"
            clearable
            @input="spuManualEdited = true"
          />
          <div class="form-tip">
            相同款号的多个 SKU 会在产品列表中自动归为一组折叠展示
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品类目" prop="category_code">
          <el-select
            v-model="form.category_code"
            :placeholder="
              categoryState.loading ? '类目加载中…' : '请选择产品类目'
            "
            :disabled="categoryState.loading"
            filterable
            clearable
            class="full"
          >
            <el-option
              v-for="item in categoryState.options"
              :key="item.code"
              :label="item.name"
              :value="item.code"
            />
          </el-select>
          <div class="form-tip" v-if="categoryState.error">
            类目加载失败，请刷新页面重试
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品名称（中文）" prop="name_cn">
          <el-input
            v-model="form.name_cn"
            placeholder="请输入中文名称"
            clearable
          />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品名称（英文）">
          <el-input
            v-model="form.name_en"
            placeholder="请输入英文名称"
            clearable
          />
        </el-form-item>
      </el-col>
      <!-- 产品状态 + 产品主图：并排在同一行（用户要求）。
           ⚠️ 用「一个 :span=24 的 el-col + 内部 grid」，而不是把两个字段各改成
           :span=12：卡内其余字段仍是无条件 :span=24 的竖向单列，只为这一组破例
           会打破 el-col 与 el-row 的直接父子一致性；grid 还能精确控制两列比例，
           完全不依赖 Element 断点（768~992px 那段空格档的坑见文件头注释）。
           两个 form-item 单独把 label-width 收到 86px：外层 el-form 是 140px，
           并排后每列只有约 245px，不收窄 label 就吃掉一半，radio 和方形图框都放不下。
           ⚠️ 86px 是实测值，不能再小：el-form-item__label 自带 12px 右内边距，
              两项又都是必填（前面有红色 * 约 8px + 4px 间距），4 个汉字约 56px，
              合计约 68px；给 74px 可用宽才不会把「产品状态 / 产品主图」折成两行。
              剩下约 159px 控件区要同时容纳 3 个状态按钮（已压到约 144px）和长方形图框。
           ⚠️ 2026-11-22 晚二次调整：用户画的红线是「上传框底边」，要求两个 label
              与状态按钮都贴这条线，而不是贴 form-item 的最底部。根因是下方
              .image-upload__bar（格式说明 + 移除按钮）占了 30px，把整个 form-item
              撑高，flex-end 便把 label 一起拖到图框下面去了。修法见样式区的
              「bar 绝对定位」注释：让 bar 不参与高度计算，图框底边就是唯一基准。 -->
      <el-col :span="24" class="form-section__pair">
        <div class="pair-grid">
          <el-form-item
            label="产品状态"
            prop="status"
            label-width="86px"
            class="pair-grid__status"
          >
            <el-radio-group v-model="form.status" class="status-radio--compact">
              <el-radio-button
                v-for="item in PRODUCT_STATUS_OPTIONS"
                :key="item.code"
                :value="item.code"
              >
                {{ item.name }}
              </el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item
            label="产品主图"
            prop="main_image"
            ref="imageItemRef"
            label-width="86px"
            class="pair-grid__image"
          >
            <!-- 主图走后端 /api/upload 传到 COS，回填的是公网 URL；
                 main_image 仍是地址字符串，列表/详情的 ProductThumb 不用改。 -->
            <div class="image-upload">
              <el-upload
                ref="uploadRef"
                action="#"
                :auto-upload="false"
                :disabled="imageUploading"
                :show-file-list="false"
                :accept="IMAGE_ACCEPT"
                :on-change="handleImageChange"
                class="image-upload__uploader"
              >
                <div v-if="imageUrl" class="image-upload__preview">
                  <img :src="imageUrl" alt="产品主图预览" />
                  <span class="image-upload__mask">{{
                    imageUploading ? "上传中…" : "点击替换"
                  }}</span>
                </div>
                <div v-else class="image-upload__placeholder">
                  <el-icon :size="22"><Plus /></el-icon>
                  <!-- 长方形框里图标与文案改成横排，短文案更克制；原来的
                       「点击上传产品主图」8 个字在窄屏仍可能折行，不用。 -->
                  <span>{{ imageUploading ? "上传中…" : "上传主图" }}</span>
                </div>
              </el-upload>
              <div class="image-upload__bar">
                <el-button
                  v-if="imageUrl"
                  link
                  type="danger"
                  size="small"
                  @click="handleImageRemove"
                >
                  移除
                </el-button>
                <!-- 这行在样式里被改成绝对定位、贴在图框下方且不参与高度计算，
                     否则会把两个 label 拖到图框底边之下（用户红线指出的错位）。
                     格式清单只删掉「支持 / 建议」这类修饰词用单行短句收住；
                     <p> 硬换行在 <span> 里是非法嵌套，不用。 -->
                <span class="form-tip">jpg / png / webp / gif · ≤10MB</span>
              </div>
            </div>
          </el-form-item>
        </div>
      </el-col>
      <el-col :span="24">
        <el-form-item label="竞品 ASIN">
          <el-input
            v-model="form.competitor_asin"
            placeholder="如：B0C8XYZ123"
            clearable
          />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品净重" prop="net_weight_g">
          <el-input v-model.number="form.net_weight_g" type="number" min="0">
            <template #append>g</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="产品本身尺寸">
          <div class="dim-triple">
            <el-input
              v-model.number="form.product_length_cm"
              type="number"
              min="0"
              placeholder="长"
            >
              <template #append>cm</template>
            </el-input>
            <span class="dim-triple__sep">×</span>
            <el-input
              v-model.number="form.product_width_cm"
              type="number"
              min="0"
              placeholder="宽"
            >
              <template #append>cm</template>
            </el-input>
            <span class="dim-triple__sep">×</span>
            <el-input
              v-model.number="form.product_height_cm"
              type="number"
              min="0"
              placeholder="高"
            >
              <template #append>cm</template>
            </el-input>
          </div>
          <div class="form-tip">产品本身长 × 宽 × 高（不含包装，选填）</div>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- ============ 分组 02：采购与供应 ============ -->
    <el-row v-if="showBatch" :gutter="0" class="form-section form-section--supply">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">{{ mode === "batch" ? "01" : "02" }}</span>
          <h3 class="form-section__title">采购与供应</h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label="供应商名称">
          <el-input
            v-model="form.supplier"
            placeholder="如：义乌市拓远家居用品有限公司"
            clearable
          />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="1688 采购链接" prop="source_url">
          <el-input
            v-model="form.source_url"
            placeholder="请粘贴商品详情页链接"
            clearable
          />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="采购单价" prop="purchase_price">
          <el-input v-model.number="form.purchase_price" type="number" min="0">
            <template #append>￥/件</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="起订量 MOQ">
          <el-input v-model.number="form.moq" type="number" min="0">
            <template #append>件</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="包材 / 贴标">
          <el-input v-model.number="form.package_cost" type="number" min="0">
            <template #append>￥/件</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="平均国内运费" prop="avg_domestic_shipping">
          <el-input
            v-model.number="form.avg_domestic_shipping"
            type="number"
            min="0"
          >
            <template #append>￥/件</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24" class="misc-cost-col">
        <el-form-item
          label="杂费 (成本)"
          prop="misc_cost_items"
          ref="miscCostItemRef"
        >
          <div class="misc-cost-box">
            <div v-if="miscCostList.length > 0" class="misc-cost-rows">
              <div
                v-for="(item, idx) in miscCostList"
                :key="idx"
                class="misc-cost-row"
              >
                <div class="misc-cost-row__group">
                  <el-input
                    v-model="item.name"
                    maxlength="50"
                    placeholder="杂费项（如：包装箱 / 配件）"
                    class="misc-cost-row__name"
                    @blur="validateMiscField"
                  />
                  <span class="misc-cost-row__colon">：</span>
                  <el-input
                    v-model.number="item.amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="金额"
                    class="misc-cost-row__amount"
                    @blur="validateMiscField"
                  >
                    <template #append>￥/件</template>
                  </el-input>
                </div>
                <el-button
                  class="misc-cost-row__del"
                  :icon="Close"
                  circle
                  plain
                  size="small"
                  title="删除该杂费项"
                  @click="handleRemoveMiscCost(idx)"
                />
              </div>
            </div>

            <div class="misc-cost-actions">
              <el-button
                class="misc-cost-add-btn"
                size="small"
                :icon="Plus"
                @click="handleAddMiscCost"
              >
                新增杂费 (成本)
              </el-button>
              <span v-if="miscCostList.length > 0" class="misc-cost-summary">
                共 {{ miscCostList.length }} 项 · 合计
                <strong>￥{{ miscCostTotal.toFixed(2) }}/件</strong>
              </span>
            </div>
          </div>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- ============ 分组 03：包装重量与尺寸 ============ -->
    <el-row v-if="showBatch" :gutter="0" class="form-section form-section--triple">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">{{ mode === "batch" ? "02" : "03" }}</span>
          <h3 class="form-section__title">包装重量与尺寸</h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label="包装长" prop="length_cm">
          <el-input v-model.number="form.length_cm" type="number" min="0">
            <template #append>cm</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="包装宽" prop="width_cm">
          <el-input v-model.number="form.width_cm" type="number" min="0">
            <template #append>cm</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="包装高" prop="height_cm">
          <el-input v-model.number="form.height_cm" type="number" min="0">
            <template #append>cm</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="含包装实重" prop="packaged_weight_g">
          <el-input
            v-model.number="form.packaged_weight_g"
            type="number"
            min="0"
          >
            <template #append>g</template>
          </el-input>
          <div class="form-tip">利润计算与 FBA 计费取这一列</div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="尺寸分段">
          <div class="size-tier">
            <el-tag
              v-if="sizeTier"
              :type="sizeTier.tag"
              effect="light"
              size="default"
            >
              {{ sizeTier.name }}
            </el-tag>
            <span v-else class="size-tier__empty"
              >填入包装长/宽/高与含包装实重后自动匹配</span
            >
            <span v-if="sizeTier" class="form-tip">{{ sizeTier.rule }}</span>
          </div>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- ============ 分组 04：头程物流 ============ -->
    <el-row v-if="showBatch" :gutter="0" class="form-section form-section--double">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">{{ mode === "batch" ? "03" : "04" }}</span>
          <h3 class="form-section__title">头程物流</h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label="头程方式">
          <el-select
            v-model="form.first_leg_method_code"
            placeholder="请选择头程方式"
            clearable
            class="full"
            @change="handleMethodChange"
          >
            <el-option
              v-for="item in FIRST_LEG_METHOD_OPTIONS"
              :key="item.code"
              :label="item.name"
              :value="item.code"
            />
          </el-select>
          <div class="form-tip" v-if="currentMethod?.remark">
            {{ currentMethod.remark }}
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="材积比（抛货）">
          <el-select
            v-model="volumeDivisor"
            class="full"
            :disabled="!!currentMethod?.volumeDivisor"
          >
            <el-option
              v-for="d in volumeDivisorOptions"
              :key="d"
              :label="d"
              :value="d"
            />
          </el-select>
          <div class="form-tip">由头程方式自动带出，选「自填」后可手工调整</div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="配送方式">
          <el-select
            v-model="form.shipping_method"
            placeholder="请选择配送方式"
            class="full"
          >
            <el-option
              v-for="item in SHIPPING_METHOD_OPTIONS"
              :key="item.code"
              :label="item.name"
              :value="item.code"
            />
          </el-select>
          <div class="form-tip" v-if="currentShippingMethod?.remark">
            {{ currentShippingMethod.remark }}
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="物流商">
          <el-input
            v-model="form.logistics_provider"
            placeholder="如：云途 / 燕文"
            clearable
          />
        </el-form-item>
      </el-col>
      <!--
        ⚠️ 排版恒定（用户 2026-11-22 要求）：不管选哪种配送方式，这一段始终渲染
        「头程运费单价」+「配送总费用」两个 el-col，绝不用 v-if 增删格子。
        原因：04 卡是 2 列 grid，字段按 DOM 顺序依次填格子；原来 SEND 比自选承运人
        少一个「头程运费单价」格子，后面「商品总数量 / 预计送达时间 / 关税率 / 关税费」
        奇偶位置全被顶偏，切换时整块排版会跳。现在格子数恒定，切换只改格子内容。

        两个「配送总费用」仍按配送方式二选一，币种和来源都不同，别互相换算：
          亚马逊SEND   → shipping_total_fee_usd（$）：亚马逊后台核算，当前产品的费用；
          自己选择承运人 → shipping_total_fee_cny（￥）：自己找物流商结算，与头程单价同组。
        这里只切换输入框（同一个 el-form-item 内），格子本身不动。
      -->
      <el-col :span="24">
        <el-form-item label="头程运费单价">
          <el-input
            v-model.number="form.first_leg_unit_price"
            type="number"
            min="0"
            :disabled="amazonSend"
            :placeholder="amazonSend ? '亚马逊SEND 无需填写' : ''"
          >
            <template #append>￥/kg</template>
          </el-input>
          <!-- SEND 不需要这个数据：框保留占位但禁用，明确告诉用户「不用填」，
               而不是突然消失让后面的字段往上窜。业务上后端也按 SEND 口径忽略它。 -->
          <div class="form-tip" v-if="amazonSend">
            亚马逊SEND 无需运费单价，此框已禁用
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item :label="amazonSend ? '配送总费用($)' : '配送总费用(￥)'">
          <el-input
            v-if="amazonSend"
            v-model.number="form.shipping_total_fee_usd"
            type="number"
            min="0"
          >
            <template #append>$</template>
          </el-input>
          <el-input
            v-else
            v-model.number="form.shipping_total_fee_cny"
            type="number"
            min="0"
          >
            <template #append>￥</template>
          </el-input>
          <div class="form-tip">
            {{
              amazonSend
                ? "亚马逊SEND 时填写：当前产品的配送费（美元），不是整票货件费用"
                : "自己选择承运人时填写：当前产品的配送总费用，与头程单价同组"
            }}
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="商品总数量">
          <el-input v-model.number="form.total_units" type="number" min="0">
            <template #append>件</template>
          </el-input>
          <div class="form-tip">
            当前产品的总数量；一行只记一种产品，不要填整票货件总件数
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="预计送达时间">
          <el-date-picker
            v-model="deliveryDateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="预计开始日期"
            end-placeholder="预计结束日期"
            :clearable="!deliveryLocked"
            :disabled="deliveryLocked"
            class="full"
          />
          <div class="form-tip" v-if="lockDelivery">
            该批次已关联货件动态，预计送达与签收状态随货件自动同步
          </div>
          <div class="form-tip" v-else-if="deliveryLocked">
            已确认送达，预计送达时间段已锁定；需要修改请先在批次卡片点击「撤销确认」
          </div>
          <div class="form-tip" v-else>
            选择预计送达时间段即进入「配送中」；在区间内确认送达判为准时，早于开始日为提前、晚于结束日为晚送达
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24" v-if="deliveryLocked">
        <el-form-item label="配送状态">
          <div class="delivery-status">
            <el-tag :type="deliveryStatusInfo.tag" effect="light">
              {{ deliveryStatusInfo.name }}
            </el-tag>
            <span v-if="deliveryDaysText" class="delivery-status__days">
              {{ deliveryDaysText }}
            </span>
            <span class="form-tip">
              实际送达 {{ text(form.actual_delivery_time) }}
            </span>
          </div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="关税率">
          <!-- 只读展示，不允许在此修改，所以只留一行说明、不写任何多余提示。
               ⚠️ 待办：目前 tariffRateText 其实是 options.js 里的前端常量
                  GLOBAL_CONFIG.tariffRate（0.25 → 25%），并没有真的调接口。
                  文案「全局参数自动读取」是业务口径，若要名副其实，可零后端改动
                  复用 GET /api/dict/table?type=sys-config 里的 DEFAULT_TARIFF_RATE 行。 -->
          <div class="readonly-value">{{ tariffRateText }}</div>
          <div class="form-tip">全局参数自动读取</div>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="关税费">
          <el-input v-model.number="form.tariff_fee" type="number" min="0">
            <template #append>￥/件</template>
          </el-input>
          <div class="form-tip">
            手工填写金额；理论值 =（采购单价 + 包材）×
            关税率，后续可改为自动计算
          </div>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- ============ 分组 05：销售信息 ============ -->
    <el-row v-if="showBatch" :gutter="0" class="form-section form-section--double">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">{{ mode === "batch" ? "04" : "05" }}</span>
          <h3 class="form-section__title">销售信息</h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label="竞品售价">
          <el-input
            v-model.number="form.competitor_price_usd"
            type="number"
            min="0"
          >
            <template #append>$</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="定价售价">
          <el-input v-model.number="form.list_price_usd" type="number" min="0">
            <template #append>$</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="预估月销量">
          <el-input
            v-model.number="form.monthly_sales_est"
            type="number"
            min="0"
          >
            <template #append>件</template>
          </el-input>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item :label="mode === 'batch' ? '本批备货量' : '首批备货量'">
          <el-input v-model.number="form.first_batch_qty" type="number" min="0">
            <template #append>件</template>
          </el-input>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- ============ 分组 06：备注 / 风险 ============ -->
    <el-row :gutter="0" class="form-section">
      <el-col :span="24" class="form-section__head-col">
        <header class="form-section__head">
          <span class="form-section__index">{{
            mode === "base" ? "02" : mode === "batch" ? "05" : "06"
          }}</span>
          <h3 class="form-section__title">
            {{ mode === "batch" ? "批次备注" : "备注 / 风险" }}
          </h3>
        </header>
      </el-col>
      <el-col :span="24">
        <el-form-item label-width="0">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="512"
            show-word-limit
            placeholder="选品结论、资质要求、风险提示等"
          />
        </el-form-item>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Close, Plus } from "@element-plus/icons-vue";
import {
  FIRST_LEG_METHOD_OPTIONS,
  SHIPPING_METHOD_OPTIONS,
  PRODUCT_STATUS_OPTIONS,
  firstLegMethodMap,
  isAmazonSend,
  resolveSizeTierByMetric,
  sizeTierMap,
  tariffRateText,
  categoryState,
  loadCategoryOptions,
  isDelivered,
  getDeliveryStatus,
  getDeliveryDaysText,
} from "../options.js";

import { uploadProductImage } from "@/api/product.js";

// 类目来自后端字典，进页面就拉（模块级缓存，多个页面只打一次接口）
onMounted(() => {
  loadCategoryOptions();
});

const props = defineProps({
  mode: { type: String, default: "all" }, // all | base | batch
  lockDelivery: { type: Boolean, default: false },
});
const showBase = computed(() => props.mode !== "batch");
const showBatch = computed(() => props.mode !== "base");

// 与父组件共享同一个表单对象引用
const form = defineModel({ type: Object, required: true });

// 款号/分组前缀自动提取（输入 SKU 时若用户未手改过款号，自动回填）
const spuManualEdited = ref(false);
const deriveSpuCode = sku => {
  const s = String(sku || "").trim();
  if (!s) return "";
  const m = s.match(/^([A-Za-z]+\d+)/);
  if (m) return m[1].toUpperCase();
  const parts = s.split("-");
  if (parts.length >= 3) return parts.slice(0, -1).join("-").toUpperCase();
  return "";
};
const handleSkuInput = val => {
  if (!spuManualEdited.value) {
    form.value.spu_code = deriveSpuCode(val);
  }
};

/* ------------------------------------------------------------------ */
/* 产品主图：选图后先调后端 /api/upload 传到 COS，回填公网 URL          */
/* 表单里存的始终是一串地址（varchar(512)），不再是 dataURL            */
/* ------------------------------------------------------------------ */
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const IMAGE_TYPES = IMAGE_ACCEPT.split(",");
const IMAGE_MAX_SIZE = 10 * 1024 * 1024; // 10MB

const uploadRef = ref();
const imageItemRef = ref();
const miscCostItemRef = ref();
const imageUploading = ref(false);

/* ------------------------------------------------------------------ */
/* 杂费(成本)动态项：默认不显示空行，点一次「新增」加一行               */
/* ------------------------------------------------------------------ */
const miscCostList = computed(() =>
  Array.isArray(form.value?.misc_cost_items) ? form.value.misc_cost_items : []
);

const miscCostTotal = computed(() =>
  miscCostList.value.reduce((acc, item) => {
    const n = Number(item?.amount);
    return acc + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0)
);

const handleAddMiscCost = () => {
  if (!Array.isArray(form.value.misc_cost_items)) {
    form.value.misc_cost_items = [];
  }
  form.value.misc_cost_items.push({ name: "", amount: null });
};

const handleRemoveMiscCost = (index) => {
  if (!Array.isArray(form.value.misc_cost_items)) return;
  form.value.misc_cost_items.splice(index, 1);
  miscCostItemRef.value?.clearValidate();
};

const validateMiscField = () => {
  miscCostItemRef.value?.validate("blur").catch(() => {});
};

// 已有 URL / 编辑态回显 / 刚上传成功的 URL，都能直接当 src
const imageUrl = computed(() => form.value.main_image || "");

const handleImageChange = async (uploadFile) => {
  const raw = uploadFile?.raw;
  if (!raw) return;
  // 每次选完立刻清空内部列表，保证连选同一张图也会触发 on-change
  uploadRef.value?.clearFiles();

  if (!IMAGE_TYPES.includes(raw.type)) {
    ElMessage.error("仅支持 jpg / png / webp / gif 格式的图片");
    return;
  }

  if (raw.size > IMAGE_MAX_SIZE) {
    ElMessage.error("图片不能超过 10MB");
    return;
  }

  imageUploading.value = true;

  try {
    // 关键改动：不再 FileReader 转 dataURL，改成先传 COS、拿回短 URL 再回填。
    // dataURL 有几 MB，varchar(512) 根本存不下；URL 才一百多字符。
    const { url } = await uploadProductImage(raw);
    form.value.main_image = url;
    // el-upload 不会触发 el-form-item 的 change 校验，手动清掉残留红字
    imageItemRef.value?.clearValidate();
  } catch (e) {
    // 这里不弹提示：request.js 的响应拦截器已经弹过后端 msg 了，再弹会重复。
    // 刻意不动 form.main_image —— 换图失败时旧图要留着，别让用户白丢一张。
  } finally {
    imageUploading.value = false;
  }
};

const handleImageRemove = () => {
  // 只清前端字段，不删 COS 对象：按定案「换图/软删先不联动删图」，
  // 以后统一用生命周期规则清理孤儿文件。
  form.value.main_image = "";
  uploadRef.value?.clearFiles();
};

const volumeDivisorOptions = [5000, 6000];
const volumeDivisor = ref(6000);

const currentMethod = computed(
  () => firstLegMethodMap[form.value.first_leg_method_code] || null
);

// 配送方式决定显示哪一组费用字段（两个「配送总费用」互斥，不会同时出现）：
// 亚马逊SEND → 配送总费用($)；自己选择承运人 → 头程运费单价 + 配送总费用(￥)。
// 空值按自选承运人处理，与详情页 / getShippingMethodName 口径一致
const amazonSend = computed(() => isAmazonSend(form.value.shipping_method));
const currentShippingMethod = computed(
  () =>
    SHIPPING_METHOD_OPTIONS.find(
      (item) => item.code === form.value.shipping_method
    ) || null
);

/* ------------------------------------------------------------------ */
/* 配送状态：确认送达后锁定预计送达时间                                  */
/* ------------------------------------------------------------------ */
// 已确认送达 = 实际送达时间有值（与后端口径一致）。此时预计送达时间不可改
const deliveryLocked = computed(() => props.lockDelivery || isDelivered(form.value));
const deliveryStatusInfo = computed(() => getDeliveryStatus(form.value));
const deliveryDaysText = computed(() => getDeliveryDaysText(form.value));

/** 预计送达时间段双向映射：[expected_delivery_date, expected_delivery_end_date] */
const deliveryDateRange = computed({
  get() {
    const start = form.value?.expected_delivery_date;
    const end = form.value?.expected_delivery_end_date || start;
    if (!start && !end) return null;
    return [start || end, end || start];
  },
  set(val) {
    if (Array.isArray(val) && val.length === 2 && val[0] && val[1]) {
      form.value.expected_delivery_date = val[0];
      form.value.expected_delivery_end_date = val[1];
    } else {
      form.value.expected_delivery_date = null;
      form.value.expected_delivery_end_date = null;
    }
  },
});
const text = (val) =>
  val === null || val === undefined || val === "" ? "--" : val;

/* 尺寸分段：只用于展示，值由下方 watch 回写到 form.size_tier_code */
const sizeTier = computed(() => {
  const key = resolveSizeTierByMetric(form.value);
  return key ? sizeTierMap[key] : null;
});

/* 长/宽/高/含包装实重任一变化 → 重算并回写。
   immediate 保证编辑态打开时，也能按库里已有的尺寸立刻算出分段 */
watch(
  () => [
    form.value.length_cm,
    form.value.width_cm,
    form.value.height_cm,
    form.value.packaged_weight_g,
  ],
  () => {
    form.value.size_tier_code = resolveSizeTierByMetric(form.value) || null;
  },
  { immediate: true }
);

// 头程方式变化时，带出材积比与默认单价
const handleMethodChange = (code) => {
  const method = firstLegMethodMap[code];
  if (!method) return;
  if (method.volumeDivisor) volumeDivisor.value = method.volumeDivisor;
  // 「自填」的默认单价是 0，不覆盖用户已填内容
  if (method.defaultUnitPrice)
    form.value.first_leg_unit_price = method.defaultUnitPrice;
};

// 供父组件在「保存 / 重置」时同步材积比等本地状态
defineExpose({
  resetLocal() {
    volumeDivisor.value = 6000;
  },
  // 暴露成方法而不是直接暴露 ref，避免父组件访问 expose 时 ref 解包的歧义
  isImageUploading: () => imageUploading.value,
});
</script>

<style lang="scss" scoped>
.product-form-fields {
  /* 一行两张分节卡：外层仍是一张内容卡，这里只做「卡内分节」。
     ⚠️ 用 grid 不用 flex：两列等宽，第 3 行不会因为某张卡字段多就错位；
     minmax(0, 1fr) 必须写，否则 flex/grid 项默认 min-width:auto，
     一条长采购链接就能把整列撑破、把另一张卡挤出视口。 */
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--cy-card-gap, 16px);
  /* 01 / 02 并排且必须等高：grid 的 stretch 会让同一行的两张卡都取这一行的
     最大高度。01 现在多了 96px 的方形主图框，02 字段更多 —— 谁高都不确定，
     但两张永远一起变，不会出现「一张卡短一截」。
     ⚠️ 这行是刻意写死的约定，别改成 start / baseline；配合下方 .form-section
     的 align-content:flex-start，多出来的高度只留在卡底空白，不会把字段间距拉散。 */
  align-items: stretch;

  /* 只有 1、2 并排；3~6 各占满整行。
     ⚠️ 这是留白的真正原因：grid 按「行」对齐，同一行较矮的卡会被 stretch
     拉到和最高卡一样高。头程物流 10 项、重量与尺寸只有 6 项，并排就会
     空出半张卡。让 3~6 独占一行后，卡片高度只由自己的内容决定。 */
  :deep(.form-section:nth-child(n + 3)) {
    grid-column: 1 / -1;
  }

  /* 通宽卡内部改回横向多列（改造前就是两列，这里用 grid 重写一遍）。
     ⚠️ display:grid 用来覆盖 el-row 自带的 flex：字段列保持无条件的
     :span="24"，列宽完全交给 grid-template-columns，不再依赖 xs/md 断点，
     也就不会在 768~992px 出现「没有类命中、列宽塌掉」的空档。
     column-gap 管列间距，行距仍由 el-form-item 的 margin-bottom 提供。 */
  :deep(.form-section--double),
  :deep(.form-section--triple) {
    display: grid;
    align-content: start;
    column-gap: 16px;
  }

  :deep(.form-section--double) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  /* 卡片 3：3 列 × 2 行 —— 第一行长宽高，第二行净重 / 含包装实重 / 尺寸分段 */
  :deep(.form-section--triple) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  /* 卡头永远独占整行，不能被算进字段列里（flex 卡上这条会被忽略，无害） */
  :deep(.form-section__head-col) {
    grid-column: 1 / -1;
  }

  /* 分节卡：不描边、不投影、不 hover 变色，只比外层卡深/浅一档。
     原因：外层 el-card 已经是一张卡，再给 6 张白卡各描一道边就成了
     「卡套卡」，视觉噪音会盖过表单本身。--el-fill-color-light 是 Element
     自带的中性填充色，亮色 #f5f7fa、暗色自动翻到亮一档，切主题零分支。 */
  :deep(.form-section) {
    box-sizing: border-box;
    min-width: 0;
    padding: 20px;
    border-radius: calc(var(--cy-card-radius, 16px) - 4px); /* 内 12 < 外 16 */
    background-color: var(--el-fill-color-light);

    /* ⚠️ 本文件最大的坑：el-row 是 flex-wrap 容器，align-content 默认 stretch。
       grid 把同一行两张卡拉到等高后，多出来的高度会被 flex 均匀分给每一行
       el-col，字段间距忽大忽小。锁成 flex-start，字段贴顶排，余量留在卡底。 */
    align-content: flex-start;
    transition: background-color var(--cy-shell-dur, 160ms)
      var(--cy-shell-ease, ease);
  }

  /* 02 采购与供应：宽屏双列下严格锁定与左侧「01 基础信息」等高，
     height: 0 + min-height: 100% 让本卡不撑高第一行轨道，多出的动态杂费行在卡内上下滚动。 */
  :deep(.form-section--supply) {
    height: 0;
    min-height: 100%;
    flex-direction: column;
    flex-wrap: nowrap;
    overflow-y: auto;
    scrollbar-width: thin;

    > .el-col {
      flex: 0 0 auto;
    }
  }

  .misc-cost-col {
    margin-top: 2px;
    padding-top: 12px;
    border-top: 1px dashed var(--el-border-color);
  }

  .misc-cost-box {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .misc-cost-rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .misc-cost-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .misc-cost-row__group {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .misc-cost-row__name {
    flex: 1;
    min-width: 0;
  }

  .misc-cost-row__colon {
    flex: none;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    user-select: none;
  }

  .misc-cost-row__amount {
    width: 150px;
    flex: none;

    :deep(.el-input__inner) {
      font-variant-numeric: tabular-nums;
    }
  }

  .misc-cost-row__del {
    flex: none;
  }

  .misc-cost-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .misc-cost-add-btn {
    border-style: dashed;
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
    background-color: transparent;

    &:hover,
    &:focus {
      border-color: var(--el-color-primary);
      color: var(--el-color-primary);
      background-color: var(--el-color-primary-light-9);
    }
  }

  .misc-cost-summary {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;

    strong {
      color: var(--el-color-primary);
      font-weight: 600;
    }
  }

  /* 卡头：编号 + 组名。故意不放图标方块、不放彩色竖条 ——
     6 张卡各来一个强调色会变成装饰噪音；编号用等宽数字安静地说明顺序。 */
  :deep(.form-section__head) {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 16px;
  }

  :deep(.form-section__index) {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    color: var(--el-text-color-placeholder);
  }

  :deep(.form-section__title) {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  /* 单列后行距统一到 16px（Element 默认 18px，与卡片 20px padding 不同频）；
     每组最后一个字段不留底距，否则卡片下方会多出一条空白带。 */
  :deep(.form-section .el-form-item) {
    margin-bottom: 16px;
  }

  :deep(.form-section .el-col:last-child > .el-form-item) {
    margin-bottom: 0;
  }

  /* 窄屏回到一张卡一行：半宽卡里再塞 140px 左标签，输入框会窄到没法填。
     通宽卡的多列要一起降成单列，否则 3 列挤在窄屏里会互相压字。 */
  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);

    :deep(.form-section--supply) {
      height: auto;
      min-height: 0;
      overflow-y: visible;
    }

    :deep(.form-section--double),
    :deep(.form-section--triple) {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* 01 卡：产品状态 + 产品主图并排一行（用户要求）。
     两列等宽；两个 form-item 的 label 已在模板里单独收窄到 86px —— 沿用
     外层 el-form 的 140px 会把控件区挤到放不下三个状态按钮，收到 72px 又会把
     「产品状态 / 产品主图」（都带必填星号）折成两行，86px 是实测的唯一可用值。

     ⚠️ 2026-11-22 晚用户看标注图两次追加，最终定案：
        ① 两个 label 与状态按钮要「居下」，且**以上传框底边为基准**（用户画的
           那条红线），不是贴 form-item 的最底部；
        ② 上传框由正方形改成长方形，并保持右对齐。
        基准为什么会跑偏：下方 .image-upload__bar（格式说明 + 移除按钮）原本是
        正常流里的第二行，占约 30px，把 .image-upload 和 form-item 一起撑高；
        flex-end 于是把 label、状态按钮拖到了「图框底边之下 30px」，正好就是
        截图里红线画在文字上方的那段错位。
        修法分三层，缺一不可：
          ① bar 改成 absolute（相对 .image-upload），不再参与高度计算 ——
             form-item 内容高度就等于上传框高度，基准线唯一；
          ② grid 层 align-items:end —— 两个 form-item 底边对齐；
          ③ form-item 层 align-items:flex-end —— Element 的 el-form-item 是 flex，
             label 默认贴顶，压到底才与控件同线。
        padding-bottom 是留给绝对定位 bar 的位置：它是 grid 容器的 padding，
        不属于列的内容盒，所以不会把列重新撑高、也不会挪动对齐基准。
        ⚠️ 别改回 start/baseline，别去掉 bar 的 absolute，也别给某一列单独加
           margin-top 硬顶下来。 */
  .pair-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: end; /* 两列底部对齐：状态列整体下沉到与长方形图框底边同一基线 */
    padding-bottom: 32px; /* 4px 网格；容纳框下方的格式说明，不计入列高 */

    /* 这一组是 01 卡最后一行，去掉底部多余的 16px，避免整张卡无端多一段空白。
       注意 .form-section .el-col:last-child > .el-form-item 那条规则命中不了这里
       （最后一个 el-col 的直接子元素是 .pair-grid，不是 form-item）。 */
    :deep(.el-form-item) {
      margin-bottom: 0;
      align-items: flex-end; /* label 与控件一起贴底，不再一上一下 */
    }
  }

  /* 状态三个选项整体收窄：默认 el-radio-button 内边距偏大，三个连起来约 156px，
     而 86px label 之后控件区只剩约 159px，余量太小容易在窄一点的窗口溢出。
     压到 8px 后约 144px，留出 15px 缓冲。字号保持 12px 不再缩，再小会看不清。 */
  :deep(.pair-grid__status .el-radio-button__inner) {
    padding: 8px 8px;
    font-size: 12px;
  }

  /* 极窄屏（手机 / 侧栏展开后的小窗）两列各只剩 ~150px，86px label 会吃掉大半，
     状态按钮和图框都放不下。这时退回上下两行，比挤在一起可读性更好。 */
  @media (max-width: 700px) {
    .pair-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
  }

  .form-tip {
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
  }

  /* 配送状态：已确认时在表单里回显结果（只读） */
  .delivery-status {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .delivery-status__days {
    font-size: 13px;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
  }

  /* 尺寸分段：只读回显，不提供人工选择 */
  .size-tier {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .size-tier__empty {
    font-size: 13px;
    color: var(--el-text-color-placeholder);
  }

  /* 只读的"伪输入框"：长得像禁用态 input，明确告诉用户这里改不了 */
  .readonly-value {
    display: inline-flex;
    align-items: center;
    min-width: 120px;
    height: 32px;
    padding: 0 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    background-color: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
  }

  /* 产品主图上传：占位框 / 预览框 / 操作条。
     ⚠️ 2026-11-22 晚用户看过方形框后要求改成横向长方形（「正方形看着不美观」）。
        高度保持 96px 不变 —— 这样「01/02 等高」和「以上传框底边为对齐基准」
        都不用重算；宽度改由控件区决定：208px 只是宽屏下的期望上限，实际被
        max-width:100% 收成控件区宽度（1440px 视口实测约 162px），比例约 1.7:1，
        仍是明显的横向长方形。别把宽写死成控件区像素值：窗口变窄/侧栏展开时
        控件区会变，写死就又溢出了。
        占位与预览共用同一组宽高变量，选图前后不跳尺寸（避免布局抖动）。 */
  .image-upload {
    --cy-upload-w: 208px;
    --cy-upload-h: 96px;
    position: relative; /* 下方 bar 的定位基准；自身高度仍只等于上传框 */
    width: 100%;

    /* el-upload 的 trigger 默认 inline，改成 block 才能稳定定位长方形框。
       ⚠️ margin-left:auto 是用户追加的「上传框右对齐」：靠左放会和左边状态列
          挤在一起、右侧空一大块；推到右边后整行的视觉重量落在两端。block
          元素在定宽父容器里 margin-left:auto 最稳，预览/占位/替换三种状态都生效。
       ⚠️ max-width:100% 不只是窄屏兜底：这一列控件区实测只有约 162px，比 208px
          窄，正是靠它把图框收进控件区；没有它，el-col 会被撑出横向滚动条。
          ≤700px 降单列后控件区更宽，图框才会接近 208px 上限。 */
    :deep(.el-upload) {
      display: block;
      width: var(--cy-upload-w);
      max-width: 100%;
      margin-left: auto;
    }

    &__placeholder {
      display: flex;
      flex-direction: row; /* 扁框里「图标 + 文案」横排，比竖排更平衡 */
      align-items: center;
      justify-content: center;
      gap: 10px;
      box-sizing: border-box;
      width: 100%;
      height: var(--cy-upload-h); /* 与预览框同尺寸，长方形 */
      padding: 6px 12px;
      border: 1px dashed var(--el-border-color);
      border-radius: 8px;
      background-color: var(--el-fill-color-lighter);
      color: var(--el-text-color-secondary);
      font-size: 12px;
      text-align: center;
      line-height: 1.35;
      transition: border-color 0.2s;

      &:hover {
        border-color: var(--el-color-primary);
      }
    }

    &__preview {
      position: relative;
      width: 100%;
      height: var(--cy-upload-h);
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;

      img {
        display: block;
        width: 100%;
        height: 100%;
        /* 商品图多为方形，长方形框里用 cover 会把主体裁掉；contain 完整显示，
           两侧留白用 fill 色阶补上，仍像一块干净的画布。 */
        object-fit: contain;
        background-color: var(--el-fill-color-lighter);
      }

      &:hover .image-upload__mask {
        opacity: 1;
      }
    }

    &__mask {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgba(0, 0, 0, 0.45);
      color: #ffffff;
      font-size: 12px;
      opacity: 0;
      transition: opacity 0.2s;
    }

    &__bar {
      /* ⚠️ 本轮最关键的一条：绝对定位，让这行不参与 form-item 的高度计算。
         否则它会把两个 label 和状态按钮一起拖到「图框底边之下约 30px」，
         正是用户红线指出的错位（详见 .pair-grid 上方注释）。
         top 用 100% + 6px 贴在框下方；right:0 与上传框右边缘对齐，
         落在 .pair-grid 预留的 32px padding 里，不与下一行内容抢位置。 */
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 0;
      white-space: nowrap; /* 格式清单不折行，避免又变成两行撑高 */
    }
  }

  .dim-triple {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;

    &__sep {
      color: var(--el-text-color-secondary);
      flex: none;
    }
  }

  &.product-form-fields--batch,
  &.product-form-fields--base {
    display: flex;
    flex-direction: column;
    gap: 14px;

    .form-section--supply {
      height: auto;
      min-height: 0;
      overflow-y: visible;
    }
  }

  .full {
    width: 100%;
  }
}

/* 主题切换时那 160ms 的背景渐变对动效敏感用户没有信息量，直接关掉 */
@media (prefers-reduced-motion: reduce) {
  .product-form-fields :deep(.form-section) {
    transition: none;
  }
}
</style>
