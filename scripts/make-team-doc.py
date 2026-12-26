# -*- coding: utf-8 -*-
"""
make-team-doc.py —— 生成《六人分工表》Word 文档

用法：
    python scripts/make-team-doc.py

改了分工后重新跑一次即可覆盖生成 docs/六人分工表.docx。
"""

import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

# ---------------- 内容 ----------------

TITLE = "四渡赤水 · 1935 军事推演"
SUBTITLE = "军事理论课程实践作业 —— 六人分工表"

ROLES = [
    ("1", "组长（管理员）",
     ["index.html", "src/main.js", "src/core/state.js",
      "src/core/game.js", "src/core/util.js"],
     "架构、回合循环、敌人 AI、评审合并 PR"),
    ("2", "成员 A · 地图",
     ["src/data/map.data.js", "src/core/mapgraph.js"],
     "地点坐标、连线、连通性、寻路"),
    ("3", "成员 B · 剧情",
     ["src/data/events.data.js", "src/core/events.js"],
     "事件卡、触发规则、数值效果"),
    ("4", "成员 C · 战斗与音效",
     ["src/core/battle.js", "src/ui/audio.js"],
     "战斗结算、平衡性、音效"),
    ("5", "成员 D · 界面",
     ["src/ui/render.js"],
     "SVG 地图绘制、HUD、交互反馈"),
    ("6", "成员 E · 视觉与测试",
     ["styles/main.css", "styles/game.css", "tests/simulate.js"],
     "配色排版、响应式、自动化自测"),
]

NOTES = [
    "每人负责的文件互不重叠，因此可以同时开工而不会在 Git 上产生冲突。",
    "分工不是围墙。需要修改他人负责的文件时，请在 Pull Request 说明中写清原因，由该文件的负责人共同评审。",
    "跨模块的接口约定（如 render.js 如何调用 Core.moveTo）见仓库 docs/开发分工.md。",
    "主分支 master 已设为保护分支，所有改动须通过 Pull Request 申请，经管理员评审后合并。",
]

HEAD_FILL = "B0342A"      # 表头底色（红军红）
ROW_FILL = "F5EFE4"       # 隔行底色
BORDER_COLOR = "8C7B66"

# ---------------- 辅助函数 ----------------


def set_run_font(run, name="宋体", size=10, bold=False, color=None):
    """设置中西文字体，中文必须额外设 w:eastAsia，否则会回退成默认字体。"""
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)

    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    for attr in ("w:eastAsia", "w:ascii", "w:hAnsi"):
        rfonts.set(qn(attr), name)


def shade_cell(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_borders(cell, color=BORDER_COLOR, size=6):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement("w:" + edge)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(size))
        el.set(qn("w:color"), color)
        borders.append(el)
    tc_pr.append(borders)


def set_repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader")
    el.set(qn("w:val"), "true")
    tr_pr.append(el)


def clear_cell(cell):
    """清空单元格默认段落。"""
    for p in list(cell.paragraphs)[1:]:
        p._element.getparent().remove(p._element)
    first = cell.paragraphs[0]
    for r in list(first.runs):
        r._element.getparent().remove(r._element)
    return first


# ---------------- 生成 ----------------

doc = Document()

# 页面：A4，常规页边距
sec = doc.sections[0]
sec.page_width = Cm(21)
sec.page_height = Cm(29.7)
sec.top_margin = Cm(2.2)
sec.bottom_margin = Cm(2.2)
sec.left_margin = Cm(2.0)
sec.right_margin = Cm(2.0)

# 正文默认样式
normal = doc.styles["Normal"]
normal.font.name = "宋体"
normal.font.size = Pt(10.5)
normal.element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")

# 标题
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(2)
set_run_font(p.add_run(TITLE), "黑体", 20, bold=True, color="B0342A")

# 副标题
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(4)
set_run_font(p.add_run(SUBTITLE), "黑体", 12, bold=False, color="4A3D31")

# 分隔线（用下边框模拟）
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(14)
p_pr = p._p.get_or_add_pPr()
p_bdr = OxmlElement("w:pBdr")
bottom = OxmlElement("w:bottom")
bottom.set(qn("w:val"), "single")
bottom.set(qn("w:sz"), "8")
bottom.set(qn("w:color"), "B0342A")
p_bdr.append(bottom)
p_pr.append(p_bdr)

# 说明引导句
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(8)
set_run_font(p.add_run("本项目共 6 人，按“每人负责一组独立文件”的原则分工，具体如下："), "宋体", 10.5)

# 表格
headers = ["序号", "角色", "负责文件", "核心任务"]
widths = [Cm(1.4), Cm(3.6), Cm(6.6), Cm(4.4)]

table = doc.add_table(rows=1, cols=4)
table.alignment = 1  # 居中
table.autofit = False
tbl_pr = table._tbl.tblPr

# 固定列宽
layout = OxmlElement("w:tblLayout")
layout.set(qn("w:type"), "fixed")
tbl_pr.append(layout)

# 表头
hdr = table.rows[0]
set_repeat_header(hdr)
for i, (text, w) in enumerate(zip(headers, widths)):
    cell = hdr.cells[i]
    cell.width = w
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    shade_cell(cell, HEAD_FILL)
    set_cell_borders(cell)
    para = clear_cell(cell)
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(4)
    set_run_font(para.add_run(text), "黑体", 10.5, bold=True, color="FFFFFF")

# 数据行
for idx, (num, role, files, task) in enumerate(ROLES):
    row = table.add_row()
    if idx % 2 == 1:
        for c in row.cells:
            shade_cell(c, ROW_FILL)

    # 序号
    cell = row.cells[0]
    cell.width = widths[0]
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_cell_borders(cell)
    para = clear_cell(cell)
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(4)
    set_run_font(para.add_run(num), "宋体", 10)

    # 角色
    cell = row.cells[1]
    cell.width = widths[1]
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_cell_borders(cell)
    para = clear_cell(cell)
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(4)
    set_run_font(para.add_run(role), "宋体", 10, bold=True)

    # 负责文件（每个文件一行）
    cell = row.cells[2]
    cell.width = widths[2]
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_cell_borders(cell)
    para = clear_cell(cell)
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(4)
    para.paragraph_format.left_indent = Cm(0.15)
    for i, f in enumerate(files):
        if i:
            para.add_run().add_break()
        set_run_font(para.add_run(f), "Consolas", 9, color="3A2F26")

    # 核心任务
    cell = row.cells[3]
    cell.width = widths[3]
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_cell_borders(cell)
    para = clear_cell(cell)
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(4)
    para.paragraph_format.left_indent = Cm(0.15)
    set_run_font(para.add_run(task), "宋体", 9.5)

# 备注
p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(16)
p.paragraph_format.space_after = Pt(6)
set_run_font(p.add_run("补充说明"), "黑体", 11, bold=True, color="B0342A")

for i, note in enumerate(NOTES, 1):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.6)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.35
    set_run_font(p.add_run("%d. %s" % (i, note)), "宋体", 10)

# 落款
p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(26)
p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
set_run_font(p.add_run("项目仓库：https://gitee.com/zhuwj1221/siduchishuixiaoyouxiwangyeban"),
             "宋体", 8.5, color="6B5D4D")

# ---------------- 保存 ----------------

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "docs", "六人分工表.docx")
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)

print("已生成：%s" % out)
print("大小：%.1f KB" % (os.path.getsize(out) / 1024))
