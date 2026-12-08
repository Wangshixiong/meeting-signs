-- ============================================================================
-- 中粮会务助手 · 人大金仓（KingbaseES V8 / V9，PostgreSQL 兼容模式）建表参考脚本
-- 与前端 src/services/contracts.ts 的 DTO 字段一一对应
--
-- 后续接入后端服务时，在前端本地创建 .env.local 并配置以下两项即可无缝切换：
--   VITE_DATA_SOURCE=api
--   VITE_API_BASE_URL=http://localhost:8080
-- （未配置时前端默认走浏览器本地存储，开箱即用）
-- ============================================================================

-- 1. 职级字典表（A/B/C/D/E 分级与礼宾排序权重）
CREATE TABLE IF NOT EXISTS sys_rank_dict (
    rank_code    VARCHAR(16)  PRIMARY KEY,
    rank_name    VARCHAR(64)  NOT NULL,
    rank_group   VARCHAR(8)   NOT NULL,
    sort_weight  INTEGER      NOT NULL DEFAULT 100,
    description  VARCHAR(255),
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE sys_rank_dict IS '企业职级字典表（sort_weight 越小礼宾位次越靠前）';

-- 2. 会议主表
CREATE TABLE IF NOT EXISTS mt_meeting (
    id                 VARCHAR(64)  PRIMARY KEY,
    meeting_title      VARCHAR(160) NOT NULL,
    meeting_date       DATE,
    venue_name         VARCHAR(128),
    sign_config_json   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    venue_state_json   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    banner_ratio       VARCHAR(16)  NOT NULL DEFAULT '16-9',
    created_by         VARCHAR(64),
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. 参会人员名单表
CREATE TABLE IF NOT EXISTS mt_participant (
    id               VARCHAR(64)  PRIMARY KEY,
    meeting_id       VARCHAR(64)  NOT NULL REFERENCES mt_meeting(id) ON DELETE CASCADE,
    person_name      VARCHAR(64)  NOT NULL,
    rank_code        VARCHAR(16)  REFERENCES sys_rank_dict(rank_code) ON UPDATE CASCADE,
    department_name  VARCHAR(128),
    display_title    VARCHAR(128),
    sort_order       INTEGER      NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_participant_meeting_order
    ON mt_participant (meeting_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_participant_rank
    ON mt_participant (meeting_id, rank_code);

-- 4. 会议室模板库表
CREATE TABLE IF NOT EXISTS mt_venue_template (
    id                VARCHAR(64)  PRIMARY KEY,
    venue_name        VARCHAR(128) NOT NULL UNIQUE,
    show_protocol_no  BOOLEAN      NOT NULL DEFAULT TRUE,
    tables_json       JSONB        NOT NULL DEFAULT '[]'::jsonb,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. 会场座位分配表（便于后端查询与智能体排座审计）
CREATE TABLE IF NOT EXISTS mt_seat_assignment (
    meeting_id      VARCHAR(64) NOT NULL REFERENCES mt_meeting(id) ON DELETE CASCADE,
    seat_key        VARCHAR(64) NOT NULL,
    participant_id  VARCHAR(64) NOT NULL REFERENCES mt_participant(id) ON DELETE CASCADE,
    protocol_no     INTEGER,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (meeting_id, seat_key)
);

-- 6. 会标配置表
CREATE TABLE IF NOT EXISTS mt_banner (
    id            VARCHAR(64)  PRIMARY KEY,
    meeting_id    VARCHAR(64)  NOT NULL REFERENCES mt_meeting(id) ON DELETE CASCADE,
    title_text    TEXT         NOT NULL,
    meeting_date  DATE,
    bg_color      VARCHAR(16)  NOT NULL DEFAULT '#A52615',
    fg_color      VARCHAR(16)  NOT NULL DEFAULT '#FFFF00',
    config_json   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    sort_order    INTEGER      NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. 签到场次表
CREATE TABLE IF NOT EXISTS mt_checkin_session (
    id                    VARCHAR(64)  PRIMARY KEY,
    meeting_id            VARCHAR(64)  NOT NULL REFERENCES mt_meeting(id) ON DELETE CASCADE,
    session_title         VARCHAR(160) NOT NULL,
    roster_snapshot_json  JSONB        NOT NULL DEFAULT '[]'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. 签到明细记录表
CREATE TABLE IF NOT EXISTS mt_checkin_record (
    session_id      VARCHAR(64) NOT NULL REFERENCES mt_checkin_session(id) ON DELETE CASCADE,
    participant_id  VARCHAR(64) NOT NULL,
    checked_in_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, participant_id)
);

-- 默认 A/B/C/D/E 职级初始化数据
INSERT INTO sys_rank_dict (rank_code, rank_name, rank_group, sort_weight, description) VALUES
    ('A1', '集团正职领导', 'A', 10, '董事长 / 党组书记 / 总经理'),
    ('A2', '集团副职领导', 'A', 20, '党组副书记 / 副总经理 / 总会计师'),
    ('B1', '部门 / 专业化公司正职', 'B', 30, '职能部门总经理 / 二级单位负责人'),
    ('B2', '部门 / 专业化公司副职', 'B', 40, '职能部门副总经理 / 二级单位副职'),
    ('C1', '高级经理 / 处长级', 'C', 50, '业务单元及职能处室负责人'),
    ('C2', '经理 / 副处级', 'C', 60, '科室负责人 / 资深项目经理'),
    ('D1', '主管 / 高级专员', 'D', 70, '核心业务骨干'),
    ('D2', '专员 / 员工', 'D', 80, '一般参会人员'),
    ('E',  '特邀嘉宾 / 外部人员', 'E', 90, '外部合作单位或列席代表')
ON CONFLICT (rank_code) DO NOTHING;
