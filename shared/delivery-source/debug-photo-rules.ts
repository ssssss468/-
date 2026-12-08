// Copied from the existing H5 photo specification; field names and limits are preserved.
export const DEBUG_PHOTO_RULES: Record<string, {[key:string]:unknown;key:string;name:string;min:number;max:number;required:boolean;description?:string;requirement?:string}[]> = {
  "0": [
    {
      "key": "overview",
      "name": "现场全景图",
      "requireAddressWatermark": true,
      "description": "出入口通道全貌（含设备、安全岛、标线及周边参照物）。须入镜项目标识、楼栋名称或客户单位牌。",
      "requirement": "机位：距设备5-8米，正面或45度斜角，确保设备完整无遮挡。 画面：横屏、清晰、光线足，须包含场所标识。 水印：全景照须添加水印（含地址、时间），案例图中至少1张带水印。",
      "requirements": [
        {
          "label": "机位",
          "text": "距设备5-8米，正面或45度斜角，确保设备完整无遮挡。"
        },
        {
          "label": "画面",
          "text": "横屏、清晰、光线足，须包含场所标识。"
        },
        {
          "label": "水印",
          "text": "全景照须添加水印（含地址、时间），案例图中至少1张带水印。"
        }
      ],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/entry-overview-1.jpg"
      ]
    },
    {
      "key": "deviceFront",
      "name": "设备正面照",
      "description": "正对设备拍摄，须包含控制箱、显示屏、闸杆/门体、识别摄像头等主要部件，且型号铭牌需可辨识。",
      "requirement": "机位：在入口和出口方向，分别正对设备3-4米处拍摄。 数量：入口方向2张（需包含起杆、落杆状态），出口方向2张。 构图：设备居中，画面占比不低于60%。 画面：确保无反光、无遮挡，型号铭牌清晰可读。",
      "requirements": [
        {
          "label": "机位",
          "text": "在入口和出口方向，分别正对设备3-4米处拍摄。"
        },
        {
          "label": "数量",
          "text": "入口方向2张（需包含起杆、落杆状态），出口方向2张。"
        },
        {
          "label": "构图",
          "text": "设备居中，画面占比不低于60%。"
        },
        {
          "label": "画面",
          "text": "确保无反光、无遮挡，型号铭牌清晰可读。"
        }
      ],
      "min": 2,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/entry-device-front-1.jpg",
        "/debug-photo-examples/entry-device-front-2.jpg"
      ]
    },
    {
      "key": "deviceSide",
      "name": "设备左右45°照",
      "description": "侧面45度角拍摄，须包含控制箱、闸杆/门体、安全岛、地面标线及设备LOGO。此角度用于展示设备厚度与安装深浅。",
      "requirement": "机位：距设备3-4米。入口方向左、右45°各1张（共2张）；出口方向左、右45°各1张（共2张）。 画面：设备完整入镜，清晰且光线充足。 细节：确保无人遮挡，且画面中须拍到设备LOGO。",
      "requirements": [
        {
          "label": "机位",
          "text": "距设备3-4米。入口方向左、右45°各1张（共2张）；出口方向左、右45°各1张（共2张）。"
        },
        {
          "label": "画面",
          "text": "设备完整入镜，清晰且光线充足。"
        },
        {
          "label": "细节",
          "text": "确保无人遮挡，且画面中须拍到设备LOGO。"
        }
      ],
      "min": 4,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/entry-device-side-1.jpg",
        "/debug-photo-examples/entry-device-side-2.jpg",
        "/debug-photo-examples/entry-device-side-3.jpg",
        "/debug-photo-examples/entry-device-side-4.jpg"
      ]
    },
    {
      "key": "detectorWire",
      "name": "车检器接线图",
      "description": "打开道闸机门，从正面拍摄闸机内部。须清晰展示地感线的接线位置、双绞密度及预留长度。",
      "requirement": "机位：正对道闸机正面，距离0.5-1米处拍摄。 画面：确保画面清晰、光线充足，且内部无异物遮挡。",
      "requirements": [
        {
          "label": "机位",
          "text": "正对道闸机正面，距离0.5-1米处拍摄。"
        },
        {
          "label": "画面",
          "text": "确保画面清晰、光线充足，且内部无异物遮挡。"
        }
      ],
      "min": 1,
      "max": 2,
      "required": false,
      "exampleImages": [
        "/debug-photo-examples/entry-detector-wire-1.jpg",
        "/debug-photo-examples/entry-detector-wire-2.png"
      ]
    },
    {
      "key": "night",
      "name": "夜间车牌识别图",
      "description": "在摄像枪或系统后台，为每条通道随机挑选1-2张夜间识别图片进行拍照。",
      "requirement": "时间：所选图片的识别时间必须为晚上。 画面：确保抓拍画面清晰。",
      "requirements": [
        {
          "label": "时间",
          "text": "所选图片的识别时间必须为晚上。"
        },
        {
          "label": "画面",
          "text": "确保抓拍画面清晰。"
        }
      ],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/entry-night-1.jpg"
      ]
    },
    {
      "key": "runningVideo",
      "name": "设备运行状态测试视频",
      "description": "录制完整功能测试视频，出入口两个方向各演示1次完整进出流程（车辆驶入触发地感 → 车牌识别 → 屏幕显示车牌 → 闸杆抬起 → 车辆通过后闸杆落下）",
      "requirement": "参数：MP4格式，分辨率≥480×360，横屏，时长≥30秒。 机位：距设备3-5米，人站在侧面跟拍，确保设备完整入镜且画面稳定不抖动。 画面：须同时拍到车辆、显示屏内容和闸杆动作。",
      "requirements": [
        {
          "label": "参数",
          "text": "MP4格式，分辨率≥480×360，横屏，时长≥30秒。"
        },
        {
          "label": "机位",
          "text": "距设备3-5米，人站在侧面跟拍，确保设备完整入镜且画面稳定不抖动。"
        },
        {
          "label": "画面",
          "text": "须同时拍到车辆、显示屏内容和闸杆动作。"
        }
      ],
      "min": 1,
      "max": 1,
      "required": true,
      "exampleVideo": "/debug-photo-examples/entry-running-video.mp4"
    }
  ],
  "1": [
    {
      "key": "overview",
      "name": "项目全图",
      "description": "项目门头照片",
      "requirement": "大气门面照，不一定含设备，含标志物，尽可能含项目名字，清晰。",
      "requirements": [
        {
          "label": "",
          "text": "大气门面照，不一定含设备，含标志物，尽可能含项目名字，清晰。"
        }
      ],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-overview-1.jpg"
      ]
    },
    {
      "key": "server",
      "name": "服务器",
      "description": "服务器位置图",
      "requirement": "",
      "requirements": [],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-server-1.png"
      ]
    },
    {
      "key": "detector",
      "name": "探测器",
      "description": "PVD效果图",
      "requirement": "3-10米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "3-10米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-detector-1.png",
        "/debug-photo-examples/parking-detector-2.jpg",
        "/debug-photo-examples/parking-detector-3.jpg"
      ]
    },
    {
      "key": "guideScreen",
      "name": "引导屏",
      "description": "引导屏图",
      "requirement": "3-10米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "3-10米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-guide-screen-1.png",
        "/debug-photo-examples/parking-guide-screen-2.jpg"
      ]
    },
    {
      "key": "queryMachine",
      "name": "查询机",
      "description": "引导屏图",
      "requirement": "1-5米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "1-5米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-query-machine-1.jpg",
        "/debug-photo-examples/parking-query-machine-2.jpg"
      ]
    },
    {
      "key": "entryScreen",
      "name": "入口屏",
      "description": "入口屏图",
      "requirement": "3-10米拍摄，每入口一张",
      "requirements": [
        {
          "label": "",
          "text": "3-10米拍摄，每入口一张"
        }
      ],
      "min": 1,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/parking-entry-screen-1.png",
        "/debug-photo-examples/parking-entry-screen-2.jpg"
      ]
    }
  ],
  "2": [
    {
      "key": "overview",
      "name": "项目全图",
      "description": "项目门头照片",
      "requirement": "能作为项目标志的图",
      "requirements": [
        {
          "label": "",
          "text": "能作为项目标志的图"
        }
      ],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "server",
      "name": "服务器",
      "description": "服务器位置图",
      "requirement": "1张",
      "requirements": [
        {
          "label": "",
          "text": "1张"
        }
      ],
      "min": 1,
      "max": 1,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "magneticManager",
      "name": "地磁管理器",
      "description": "地磁管理的图",
      "requirement": "1-5米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "1-5米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "magneticDetector",
      "name": "地磁探测器",
      "description": "地磁探测器的图",
      "requirement": "1-5米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "1-5米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "other",
      "name": "其他路边设备",
      "description": "",
      "requirement": "1-5米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "1-5米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "guidance",
      "name": "诱导屏",
      "description": "诱导屏图",
      "requirement": "3-10米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "3-10米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": []
    },
    {
      "key": "remaining",
      "name": "余位灯箱",
      "description": "余位灯箱图",
      "requirement": "3-10米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "3-10米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": []
    }
  ],
  "3": [
    {
      "key": "overview",
      "name": "项目全图",
      "description": "项目门头照片",
      "requirement": "大气门面照，不一定含设备，含标志物，尽可能含项目名字，清晰。",
      "requirements": [
        {
          "label": "",
          "text": "大气门面照，不一定含设备，含标志物，尽可能含项目名字，清晰。"
        }
      ],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-overview-1.jpg"
      ]
    },
    {
      "key": "pedestrianGate",
      "name": "人行通道闸",
      "description": "通道闸照片",
      "requirement": "每组须拍，不需要每台一张，同一组能看到全部设备的一张照片即可；2-8米拍摄",
      "requirements": [
        {
          "label": "",
          "text": "每组须拍，不需要每台一张，同一组能看到全部设备的一张照片即可；2-8米拍摄"
        }
      ],
      "min": 1,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-pedestrian-gate-1.jpg",
        "/debug-photo-examples/access-pedestrian-gate-2.jpg"
      ]
    },
    {
      "key": "cardIssuer",
      "name": "发卡器",
      "description": "发卡器照片",
      "requirement": "0.5~1米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "0.5~1米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-card-issuer-1.jpg",
        "/debug-photo-examples/access-card-issuer-2.jpg"
      ]
    },
    {
      "key": "accessController",
      "name": "门禁控制器",
      "description": "门禁控制器照片",
      "requirement": "0.5~1米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "0.5~1米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-controller-1.jpg",
        "/debug-photo-examples/access-controller-2.jpg"
      ]
    },
    {
      "key": "cardReader",
      "name": "门禁刷卡器",
      "description": "门禁刷卡器照片",
      "requirement": "0.5~1米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "0.5~1米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-card-reader-1.jpg",
        "/debug-photo-examples/access-card-reader-2.jpg"
      ]
    },
    {
      "key": "faceMachine",
      "name": "人脸机",
      "description": "人脸机照片",
      "requirement": "0.5~1米拍摄，不少于2张",
      "requirements": [
        {
          "label": "",
          "text": "0.5~1米拍摄，不少于2张"
        }
      ],
      "min": 2,
      "max": 4,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-face-machine-1.jpg",
        "/debug-photo-examples/access-face-machine-2.png"
      ]
    },
    {
      "key": "server",
      "name": "服务器",
      "description": "服务器位置图",
      "requirement": "",
      "requirements": [],
      "min": 1,
      "max": 2,
      "required": true,
      "exampleImages": [
        "/debug-photo-examples/access-server-1.png"
      ]
    }
  ]
};
