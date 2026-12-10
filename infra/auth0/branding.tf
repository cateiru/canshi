# ログイン画面（Universal Login）の見た目。CANSHI のデザイントークン（packages/shared/src/styles/tokens.css の
# ライトテーマ）とログイン画面（src/features/auth/presentation/LoginView.module.css）に合わせる（#799）。
# テーマはライト・ダークを切り替えられないため、ライトテーマの色だけを使う。HTML・CSS を書けるページテンプレートは
# カスタムドメインが要るため使わない（README.md の「ログイン画面の見た目」）
locals {
  # tokens.css の色。color-mix で作る色は、白の背景（--color-bg）に混ぜた値を 16 進数にしたもの
  canshi_colors = {
    bg            = "#ffffff" # --color-bg
    ink           = "#2e3142" # --color-ink
    ink_muted     = "#5c5e6c" # --color-ink-muted（ink 78%）
    border_input  = "#7d7f8a" # --color-border-input（ink 62%）
    border_subtle = "#e0e0e3" # --color-border-subtle（ink 15%）
    surface       = "#f7f7f7" # ログイン画面の面（ink 4%。.welcome の background）
    accent_strong = "#9a4b13" # --color-accent-strong（オレンジ。フォーカス・入力欄の hover の色）
    error         = "#bd3528" # --color-error-strong
    success       = "#26732e" # --color-success-strong
  }
}

resource "auth0_branding_theme" "this" {
  display_name = "CANSHI"

  colors {
    # ボタン：primary は濃い地に白い文字（Button の .primary）、secondary は枠だけ
    primary_button          = local.canshi_colors.ink
    primary_button_label    = local.canshi_colors.bg
    secondary_button_border = local.canshi_colors.border_input
    secondary_button_label  = local.canshi_colors.ink
    base_hover_color        = "#000000"

    # フォーカスの枠・入力欄を選んだときの枠とラベル・リンクは、CANSHI のフォーカスの色（--color-focus-ring）にする
    base_focus_color         = local.canshi_colors.accent_strong
    links_focused_components = local.canshi_colors.accent_strong

    header    = local.canshi_colors.ink
    body_text = local.canshi_colors.ink
    icons     = local.canshi_colors.ink_muted

    # 入力欄は面（surface）の上に白い地で置く（FormField の .input）
    input_background          = local.canshi_colors.bg
    input_border              = local.canshi_colors.border_input
    input_filled_text         = local.canshi_colors.ink
    input_labels_placeholders = local.canshi_colors.ink_muted

    error   = local.canshi_colors.error
    success = local.canshi_colors.success

    widget_background = local.canshi_colors.surface
    widget_border     = local.canshi_colors.border_subtle
  }

  borders {
    # --radius-base（8px）。ログイン画面の面は角丸 16px で、枠と影を付けない
    buttons_style        = "rounded"
    button_border_radius = 8
    button_border_weight = 1
    inputs_style         = "rounded"
    input_border_radius  = 8
    input_border_weight  = 1
    widget_corner_radius = 16
    widget_border_weight = 0
    show_widget_shadow   = false
  }

  fonts {
    # CANSHI は Web フォントを使わず端末の文字（--font-sans）で表示するため、フォント（font_url）は指定しない。
    # 本文の文字サイズの基準（16px）に対する割合（%）。本文・リンクは --text-sm（15px）、
    # ボタンは送信ボタン（Button の [type="submit"]）の --text-md（17px）の太字、見出しは --text-lg（20px）の太字
    reference_text_size = 16
    links_style         = "underlined"

    title {
      bold = true
      size = 125
    }

    subtitle {
      bold = false
      size = 93.75
    }

    body_text {
      bold = false
      size = 93.75
    }

    buttons_text {
      bold = true
      size = 106.25
    }

    input_labels {
      bold = false
      size = 100
    }

    links {
      bold = false
      size = 93.75
    }
  }

  page_background {
    background_color = local.canshi_colors.bg
    page_layout      = "center"
  }

  widget {
    # ログイン画面と同じく、アイコンを 64px で真ん中に出す
    logo_url              = local.logo_url
    logo_height           = 64
    logo_position         = "center"
    header_text_alignment = "center"
    social_buttons_layout = "bottom"
  }
}
