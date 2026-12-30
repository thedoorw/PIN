// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import { G } from '../platform/core/state.js';

const ICAD_V097_BUILTIN_STYLE_GRAMMARS = {
  "BAUHAUS": {
    "metadata": {
      "database": "BAUHAUS_Grammar_Database",
      "version": "0.1-starter",
      "appendix": "Appendix A Starter",
      "style_id": "BAUHAUS",
      "source_style": "Bauhaus Clean Geometric Poster",
      "purpose": "Importable starter style grammar database for iCAD V0.98 built-in multi-style smoke testing",
      "style_identity": {
        "name": "Bauhaus Clean Geometric Poster",
        "version": "0.1-starter",
        "description": "A starter grammar for clean Bauhaus-like geometric posters using primary colors, black structure, grid tension, circles, rectangles, and diagonal bars."
      }
    },
    "principles": {
      "geometry": "simple_editable_geometry",
      "color": "style_specific_limited_palette",
      "composition": "clear_poster_structure",
      "meaning": "poster_grammar_not_texture_filter",
      "output": "editable_geometric_poster",
      "core_rules": [
        "Use circle, rectangle, bar, and semicircle as the core vocabulary.",
        "Prefer primary colors with black as structure.",
        "Use grid order but allow one strong diagonal or asymmetry.",
        "Keep shapes large, flat, and editable."
      ]
    },
    "layout_parameters": {
      "white_space": {
        "minimal_dense": [
          0.18,
          0.3
        ],
        "balanced": [
          0.3,
          0.48
        ],
        "quiet_minimal": [
          0.48,
          0.68
        ]
      },
      "main_shape_area_ratio": {
        "small_focus": [
          0.18,
          0.3
        ],
        "standard_focus": [
          0.3,
          0.5
        ],
        "dominant_focus": [
          0.5,
          0.7
        ]
      },
      "color_ratios": {
        "background": [
          0.34,
          0.56
        ],
        "main_color": [
          0.18,
          0.38
        ],
        "secondary_color": [
          0.1,
          0.26
        ],
        "accent_colors": [
          0.04,
          0.16
        ],
        "black_or_dark": [
          0.06,
          0.25
        ]
      }
    },
    "composition_categories": [
      {
        "id": "central_mass",
        "description": "Single dominant poster mass with controlled counterweights.",
        "parameters": {
          "main_shape_area_ratio": [
            0.35,
            0.58
          ],
          "density": "medium"
        }
      },
      {
        "id": "mosaic_grid",
        "description": "Grid-based poster structure with editable geometric cells.",
        "parameters": {
          "grid": [
            [
              4,
              5
            ],
            [
              5,
              7
            ],
            [
              6,
              8
            ]
          ],
          "density": "high"
        }
      },
      {
        "id": "rect_stack",
        "description": "Stacked bars, columns, and rectangular fields.",
        "parameters": {
          "rect_count": [
            5,
            14
          ],
          "density": "medium_high"
        }
      },
      {
        "id": "diagonal_motion",
        "description": "Diagonal poster movement with bars and cropped shapes.",
        "parameters": {
          "axis_angle": [
            18,
            42
          ],
          "density": "medium_high"
        }
      }
    ],
    "unit_categories": [
      {
        "id": "circle",
        "geometry": "circle",
        "roles": [
          "main_shape",
          "accent",
          "rhythm_dot"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "rectangle_block",
        "geometry": "rectangle",
        "roles": [
          "mass",
          "grid_cell",
          "stack"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "thick_bar",
        "geometry": "line_with_weight",
        "roles": [
          "rhythm",
          "divider",
          "direction"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          15,
          -15,
          30,
          -30
        ],
        "crop_allowed": true
      },
      {
        "id": "half_circle",
        "geometry": "semicircle",
        "roles": [
          "cell_unit",
          "window",
          "symbol"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          180,
          270
        ],
        "crop_allowed": true
      },
      {
        "id": "dot_array",
        "geometry": "repeated_circles",
        "roles": [
          "counterweight",
          "rhythm"
        ],
        "scale": [
          "small",
          "medium"
        ],
        "crop_allowed": false
      }
    ],
    "palette_presets": [
      {
        "id": "BAUHAUS_PRIMARY_CLEAN",
        "background": "#F7F1DF",
        "colors": [
          "#111111",
          "#E53935",
          "#FDD835",
          "#1565C0",
          "#FFFFFF"
        ],
        "roles": {
          "background": "#F7F1DF",
          "structure": "#111111",
          "main": "#E53935",
          "secondary": "#1565C0",
          "accent": "#FDD835"
        },
        "black_ratio": [
          0.1,
          0.3
        ],
        "high_chroma_ratio": [
          0.3,
          0.55
        ]
      },
      {
        "id": "BAUHAUS_BLACK_RED",
        "background": "#F3EAD7",
        "colors": [
          "#101010",
          "#D7322D",
          "#F2C94C",
          "#1F5EA8",
          "#FFFFFF"
        ],
        "roles": {
          "background": "#F3EAD7",
          "structure": "#101010",
          "main": "#D7322D",
          "secondary": "#1F5EA8",
          "accent": "#F2C94C"
        },
        "black_ratio": [
          0.16,
          0.36
        ],
        "high_chroma_ratio": [
          0.24,
          0.48
        ]
      }
    ],
    "composition_presets": [
      {
        "id": "BAUHAUS_GRID_PRIMARY",
        "composition": "mosaic_grid",
        "palette": "BAUHAUS_PRIMARY_CLEAN",
        "main_units": [
          "rectangle_block",
          "circle",
          "half_circle"
        ],
        "secondary_units": [
          "thick_bar",
          "dot_array"
        ],
        "grid_options": [
          [
            4,
            5
          ],
          [
            5,
            7
          ]
        ],
        "cell_fill_probability": [
          0.58,
          0.78
        ],
        "white_space_ratio": [
          0.2,
          0.38
        ],
        "density": "high",
        "visual_center": [
          0.5,
          0.5
        ]
      },
      {
        "id": "BAUHAUS_DIAGONAL_BALANCE",
        "composition": "diagonal_motion",
        "palette": "BAUHAUS_BLACK_RED",
        "main_units": [
          "thick_bar",
          "rectangle_block",
          "circle"
        ],
        "secondary_units": [
          "dot_array",
          "half_circle"
        ],
        "axis_angle": [
          22,
          38
        ],
        "white_space_ratio": [
          0.28,
          0.46
        ],
        "density": "medium_high",
        "visual_center": [
          0.52,
          0.48
        ]
      }
    ],
    "motif_presets": [
      {
        "id": "BAUHAUS_CIRCLE_BAR",
        "units": [
          "circle",
          "thick_bar",
          "rectangle_block"
        ],
        "arrangement": "circle_intersected_by_bar",
        "scale_sequence": [
          1.0,
          0.88,
          0.62
        ],
        "color_mode": "primary_plus_black",
        "roles": [
          "focus",
          "structure"
        ]
      },
      {
        "id": "BAUHAUS_HALF_DISC",
        "units": [
          "half_circle",
          "rectangle_block"
        ],
        "arrangement": "grid_cell_symbol",
        "scale_sequence": [
          1.0,
          1.0
        ],
        "color_mode": "two_color",
        "roles": [
          "cell_unit",
          "rhythm"
        ]
      }
    ],
    "generation_rules": [
      {
        "id": "start_with_style_structure",
        "description": "Select the style-specific composition preset before placing motifs."
      },
      {
        "id": "preserve_editability",
        "description": "Every generated result remains editable CAD geometry."
      },
      {
        "id": "limit_palette",
        "description": "Keep colors limited and intentional for poster clarity."
      },
      {
        "id": "avoid_texture_dependency",
        "description": "Do not rely on bitmap texture to imitate the style."
      }
    ],
    "qa_metrics": {
      "style_readiness_score": {
        "inputs": [
          "palettes",
          "compositions",
          "motifs",
          "quickStart"
        ],
        "target": "ready_for_makeposter"
      },
      "editability_score": {
        "inputs": [
          "unit_geometry",
          "cad_objects"
        ],
        "target": "fully_editable_geometric_output"
      }
    }
  },
  "SWISS_POSTER": {
    "metadata": {
      "database": "SWISS_POSTER_Grammar_Database",
      "version": "0.1-starter",
      "appendix": "Appendix A Starter",
      "style_id": "SWISS_POSTER",
      "source_style": "Swiss Poster Grid System",
      "purpose": "Importable starter style grammar database for iCAD V0.98 built-in multi-style smoke testing",
      "style_identity": {
        "name": "Swiss Poster Grid System",
        "version": "0.1-starter",
        "description": "A starter grammar for Swiss-style poster layouts using modular grids, restrained palettes, asymmetric alignment, strong margins, and typographic placeholder blocks."
      }
    },
    "principles": {
      "geometry": "simple_editable_geometry",
      "color": "style_specific_limited_palette",
      "composition": "clear_poster_structure",
      "meaning": "poster_grammar_not_texture_filter",
      "output": "editable_geometric_poster",
      "core_rules": [
        "Use a clear modular grid before placing objects.",
        "Preserve large margins and asymmetric balance.",
        "Treat rectangles as typographic placeholders, not decoration.",
        "Use one accent color sparingly."
      ]
    },
    "layout_parameters": {
      "white_space": {
        "minimal_dense": [
          0.18,
          0.3
        ],
        "balanced": [
          0.3,
          0.48
        ],
        "quiet_minimal": [
          0.48,
          0.68
        ]
      },
      "main_shape_area_ratio": {
        "small_focus": [
          0.18,
          0.3
        ],
        "standard_focus": [
          0.3,
          0.5
        ],
        "dominant_focus": [
          0.5,
          0.7
        ]
      },
      "color_ratios": {
        "background": [
          0.34,
          0.56
        ],
        "main_color": [
          0.18,
          0.38
        ],
        "secondary_color": [
          0.1,
          0.26
        ],
        "accent_colors": [
          0.04,
          0.16
        ],
        "black_or_dark": [
          0.06,
          0.25
        ]
      }
    },
    "composition_categories": [
      {
        "id": "central_mass",
        "description": "Single dominant poster mass with controlled counterweights.",
        "parameters": {
          "main_shape_area_ratio": [
            0.35,
            0.58
          ],
          "density": "medium"
        }
      },
      {
        "id": "mosaic_grid",
        "description": "Grid-based poster structure with editable geometric cells.",
        "parameters": {
          "grid": [
            [
              4,
              5
            ],
            [
              5,
              7
            ],
            [
              6,
              8
            ]
          ],
          "density": "high"
        }
      },
      {
        "id": "rect_stack",
        "description": "Stacked bars, columns, and rectangular fields.",
        "parameters": {
          "rect_count": [
            5,
            14
          ],
          "density": "medium_high"
        }
      },
      {
        "id": "diagonal_motion",
        "description": "Diagonal poster movement with bars and cropped shapes.",
        "parameters": {
          "axis_angle": [
            18,
            42
          ],
          "density": "medium_high"
        }
      }
    ],
    "unit_categories": [
      {
        "id": "circle",
        "geometry": "circle",
        "roles": [
          "main_shape",
          "accent",
          "rhythm_dot"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "rectangle_block",
        "geometry": "rectangle",
        "roles": [
          "mass",
          "grid_cell",
          "stack"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "thick_bar",
        "geometry": "line_with_weight",
        "roles": [
          "rhythm",
          "divider",
          "direction"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          15,
          -15,
          30,
          -30
        ],
        "crop_allowed": true
      },
      {
        "id": "half_circle",
        "geometry": "semicircle",
        "roles": [
          "cell_unit",
          "window",
          "symbol"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          180,
          270
        ],
        "crop_allowed": true
      },
      {
        "id": "dot_array",
        "geometry": "repeated_circles",
        "roles": [
          "counterweight",
          "rhythm"
        ],
        "scale": [
          "small",
          "medium"
        ],
        "crop_allowed": false
      }
    ],
    "palette_presets": [
      {
        "id": "SWISS_GRID_NEUTRAL",
        "background": "#F4F2EA",
        "colors": [
          "#111111",
          "#D43D2F",
          "#1F5D8C",
          "#D8D4C8",
          "#FFFFFF"
        ],
        "roles": {
          "background": "#F4F2EA",
          "structure": "#111111",
          "main": "#D43D2F",
          "secondary": "#1F5D8C",
          "accent": "#D8D4C8"
        },
        "black_ratio": [
          0.08,
          0.22
        ],
        "high_chroma_ratio": [
          0.1,
          0.3
        ]
      },
      {
        "id": "SWISS_MONO_ACCENT",
        "background": "#F8F8F4",
        "colors": [
          "#111111",
          "#FFFFFF",
          "#BFC5C8",
          "#E23D35",
          "#6B7378"
        ],
        "roles": {
          "background": "#F8F8F4",
          "structure": "#111111",
          "main": "#111111",
          "secondary": "#BFC5C8",
          "accent": "#E23D35"
        },
        "black_ratio": [
          0.14,
          0.34
        ],
        "high_chroma_ratio": [
          0.03,
          0.12
        ]
      }
    ],
    "composition_presets": [
      {
        "id": "SWISS_ASYMMETRIC_GRID",
        "composition": "rect_stack",
        "palette": "SWISS_GRID_NEUTRAL",
        "main_units": [
          "rectangle_block",
          "thick_bar"
        ],
        "secondary_units": [
          "circle",
          "dot_array"
        ],
        "rect_count": [
          6,
          14
        ],
        "white_space_ratio": [
          0.42,
          0.62
        ],
        "density": "medium",
        "visual_center": [
          0.42,
          0.52
        ]
      },
      {
        "id": "SWISS_LEFT_OFFSET_FIELD",
        "composition": "left_right_offset",
        "palette": "SWISS_MONO_ACCENT",
        "main_units": [
          "rectangle_block",
          "thick_bar"
        ],
        "secondary_units": [
          "dot_array",
          "circle"
        ],
        "main_x_position": [
          0.34,
          0.42
        ],
        "white_space_ratio": [
          0.46,
          0.68
        ],
        "density": "low_medium",
        "visual_center": [
          0.38,
          0.5
        ]
      }
    ],
    "motif_presets": [
      {
        "id": "SWISS_TEXT_BLOCKS",
        "units": [
          "rectangle_block",
          "thick_bar"
        ],
        "arrangement": "left_aligned_modular_blocks",
        "scale_sequence": [
          1.0,
          0.72,
          0.48
        ],
        "color_mode": "black_gray_accent",
        "roles": [
          "typographic_placeholder",
          "grid_weight"
        ]
      },
      {
        "id": "SWISS_DOT_INDEX",
        "units": [
          "dot_array"
        ],
        "arrangement": "edge_index_marks",
        "scale_sequence": [
          0.6,
          1.0
        ],
        "color_mode": "single_accent",
        "roles": [
          "counterweight",
          "metadata_zone"
        ]
      }
    ],
    "generation_rules": [
      {
        "id": "start_with_style_structure",
        "description": "Select the style-specific composition preset before placing motifs."
      },
      {
        "id": "preserve_editability",
        "description": "Every generated result remains editable CAD geometry."
      },
      {
        "id": "limit_palette",
        "description": "Keep colors limited and intentional for poster clarity."
      },
      {
        "id": "avoid_texture_dependency",
        "description": "Do not rely on bitmap texture to imitate the style."
      }
    ],
    "qa_metrics": {
      "style_readiness_score": {
        "inputs": [
          "palettes",
          "compositions",
          "motifs",
          "quickStart"
        ],
        "target": "ready_for_makeposter"
      },
      "editability_score": {
        "inputs": [
          "unit_geometry",
          "cad_objects"
        ],
        "target": "fully_editable_geometric_output"
      }
    }
  },
  "JAPANESE_MINIMAL": {
    "metadata": {
      "database": "JAPANESE_MINIMAL_Grammar_Database",
      "version": "0.1-starter",
      "appendix": "Appendix A Starter",
      "style_id": "JAPANESE_MINIMAL",
      "source_style": "Japanese Minimal Poster",
      "purpose": "Importable starter style grammar database for iCAD V0.98 built-in multi-style smoke testing",
      "style_identity": {
        "name": "Japanese Minimal Poster",
        "version": "0.1-starter",
        "description": "A starter grammar for quiet Japanese-minimal geometric posters using restrained color, large negative space, delicate asymmetry, and a few edited geometric marks."
      }
    },
    "principles": {
      "geometry": "simple_editable_geometry",
      "color": "style_specific_limited_palette",
      "composition": "clear_poster_structure",
      "meaning": "poster_grammar_not_texture_filter",
      "output": "editable_geometric_poster",
      "core_rules": [
        "Begin with negative space, then place only a few marks.",
        "Use muted paper tones and restrained dark structure.",
        "Prefer off-center balance over full symmetry.",
        "Keep the output geometric and editable, not brush-textured."
      ]
    },
    "layout_parameters": {
      "white_space": {
        "minimal_dense": [
          0.18,
          0.3
        ],
        "balanced": [
          0.3,
          0.48
        ],
        "quiet_minimal": [
          0.48,
          0.68
        ]
      },
      "main_shape_area_ratio": {
        "small_focus": [
          0.18,
          0.3
        ],
        "standard_focus": [
          0.3,
          0.5
        ],
        "dominant_focus": [
          0.5,
          0.7
        ]
      },
      "color_ratios": {
        "background": [
          0.34,
          0.56
        ],
        "main_color": [
          0.18,
          0.38
        ],
        "secondary_color": [
          0.1,
          0.26
        ],
        "accent_colors": [
          0.04,
          0.16
        ],
        "black_or_dark": [
          0.06,
          0.25
        ]
      }
    },
    "composition_categories": [
      {
        "id": "central_mass",
        "description": "Single dominant poster mass with controlled counterweights.",
        "parameters": {
          "main_shape_area_ratio": [
            0.35,
            0.58
          ],
          "density": "medium"
        }
      },
      {
        "id": "mosaic_grid",
        "description": "Grid-based poster structure with editable geometric cells.",
        "parameters": {
          "grid": [
            [
              4,
              5
            ],
            [
              5,
              7
            ],
            [
              6,
              8
            ]
          ],
          "density": "high"
        }
      },
      {
        "id": "rect_stack",
        "description": "Stacked bars, columns, and rectangular fields.",
        "parameters": {
          "rect_count": [
            5,
            14
          ],
          "density": "medium_high"
        }
      },
      {
        "id": "diagonal_motion",
        "description": "Diagonal poster movement with bars and cropped shapes.",
        "parameters": {
          "axis_angle": [
            18,
            42
          ],
          "density": "medium_high"
        }
      }
    ],
    "unit_categories": [
      {
        "id": "circle",
        "geometry": "circle",
        "roles": [
          "main_shape",
          "accent",
          "rhythm_dot"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "rectangle_block",
        "geometry": "rectangle",
        "roles": [
          "mass",
          "grid_cell",
          "stack"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "crop_allowed": true
      },
      {
        "id": "thick_bar",
        "geometry": "line_with_weight",
        "roles": [
          "rhythm",
          "divider",
          "direction"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          15,
          -15,
          30,
          -30
        ],
        "crop_allowed": true
      },
      {
        "id": "half_circle",
        "geometry": "semicircle",
        "roles": [
          "cell_unit",
          "window",
          "symbol"
        ],
        "scale": [
          "small",
          "medium",
          "large"
        ],
        "rotation": [
          0,
          90,
          180,
          270
        ],
        "crop_allowed": true
      },
      {
        "id": "dot_array",
        "geometry": "repeated_circles",
        "roles": [
          "counterweight",
          "rhythm"
        ],
        "scale": [
          "small",
          "medium"
        ],
        "crop_allowed": false
      }
    ],
    "palette_presets": [
      {
        "id": "JAPANESE_QUIET_PAPER",
        "background": "#F7F1E6",
        "colors": [
          "#1B1B1B",
          "#B5473A",
          "#D8C7A4",
          "#6A7F5F",
          "#FFFFFF"
        ],
        "roles": {
          "background": "#F7F1E6",
          "structure": "#1B1B1B",
          "main": "#B5473A",
          "secondary": "#6A7F5F",
          "accent": "#D8C7A4"
        },
        "black_ratio": [
          0.04,
          0.15
        ],
        "high_chroma_ratio": [
          0.06,
          0.22
        ]
      },
      {
        "id": "JAPANESE_INK_ACCENT",
        "background": "#F3EFE5",
        "colors": [
          "#111111",
          "#EFE7D8",
          "#C43C2F",
          "#9AA18D",
          "#FFFFFF"
        ],
        "roles": {
          "background": "#F3EFE5",
          "structure": "#111111",
          "main": "#111111",
          "secondary": "#9AA18D",
          "accent": "#C43C2F"
        },
        "black_ratio": [
          0.08,
          0.22
        ],
        "high_chroma_ratio": [
          0.03,
          0.14
        ]
      }
    ],
    "composition_presets": [
      {
        "id": "JAPANESE_EMPTY_FIELD_MARK",
        "composition": "top_bottom_weight",
        "palette": "JAPANESE_QUIET_PAPER",
        "main_units": [
          "circle",
          "rectangle_block"
        ],
        "secondary_units": [
          "dot_array",
          "thick_bar"
        ],
        "main_y_position": [
          0.32,
          0.7
        ],
        "white_space_ratio": [
          0.54,
          0.76
        ],
        "density": "low",
        "visual_center": [
          0.52,
          0.42
        ]
      },
      {
        "id": "JAPANESE_OFFSET_SYMBOL",
        "composition": "left_right_offset",
        "palette": "JAPANESE_INK_ACCENT",
        "main_units": [
          "circle",
          "half_circle",
          "rectangle_block"
        ],
        "secondary_units": [
          "thick_bar",
          "dot_array"
        ],
        "main_x_position": [
          0.3,
          0.66
        ],
        "white_space_ratio": [
          0.5,
          0.72
        ],
        "density": "low_medium",
        "visual_center": [
          0.6,
          0.48
        ]
      }
    ],
    "motif_presets": [
      {
        "id": "JAPANESE_SINGLE_MARK",
        "units": [
          "circle",
          "thick_bar"
        ],
        "arrangement": "single_mark_with_counterweight",
        "scale_sequence": [
          1.0,
          0.36
        ],
        "color_mode": "ink_plus_one_accent",
        "roles": [
          "focus",
          "quiet_counterweight"
        ]
      },
      {
        "id": "JAPANESE_EDGE_DOTS",
        "units": [
          "dot_array"
        ],
        "arrangement": "sparse_edge_rhythm",
        "scale_sequence": [
          0.4,
          0.8
        ],
        "color_mode": "muted_single_color",
        "roles": [
          "breathing_space",
          "rhythm"
        ]
      }
    ],
    "generation_rules": [
      {
        "id": "start_with_style_structure",
        "description": "Select the style-specific composition preset before placing motifs."
      },
      {
        "id": "preserve_editability",
        "description": "Every generated result remains editable CAD geometry."
      },
      {
        "id": "limit_palette",
        "description": "Keep colors limited and intentional for poster clarity."
      },
      {
        "id": "avoid_texture_dependency",
        "description": "Do not rely on bitmap texture to imitate the style."
      }
    ],
    "qa_metrics": {
      "style_readiness_score": {
        "inputs": [
          "palettes",
          "compositions",
          "motifs",
          "quickStart"
        ],
        "target": "ready_for_makeposter"
      },
      "editability_score": {
        "inputs": [
          "unit_geometry",
          "cad_objects"
        ],
        "target": "fully_editable_geometric_output"
      }
    }
  }
};
G.ICAD_V097_BUILTIN_STYLE_GRAMMARS = ICAD_V097_BUILTIN_STYLE_GRAMMARS;
export { ICAD_V097_BUILTIN_STYLE_GRAMMARS };
