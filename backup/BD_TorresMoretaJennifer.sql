--
-- PostgreSQL database dump
--

\restrict 4cLSUUIzZBbBj4QaRLlxAh6AzK7LGsYk1huF2Kw2naiVw6R89H8GOJB6oE3xOLR

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: ecommerce; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA ecommerce;


ALTER SCHEMA ecommerce OWNER TO postgres;

--
-- Name: fn_recalculate_order_total(); Type: FUNCTION; Schema: ecommerce; Owner: postgres
--

CREATE FUNCTION ecommerce.fn_recalculate_order_total() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    UPDATE orders
    SET total_amount = (
        SELECT COALESCE(SUM(quantity * unit_price), 0)
        FROM order_item
        WHERE order_id = NEW.order_id
    ),
    updated_at = CURRENT_TIMESTAMP
    WHERE order_id = NEW.order_id;
    RETURN NEW;
END;
$$;


ALTER FUNCTION ecommerce.fn_recalculate_order_total() OWNER TO postgres;

--
-- Name: fn_reduce_stock(); Type: FUNCTION; Schema: ecommerce; Owner: postgres
--

CREATE FUNCTION ecommerce.fn_reduce_stock() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.status = 'confirmed' AND OLD.status = 'pending' THEN
        UPDATE product p
        SET stock_qty = stock_qty - oi.quantity
        FROM order_item oi
        WHERE oi.order_id = NEW.order_id
          AND oi.product_id = p.product_id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION ecommerce.fn_reduce_stock() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: address; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.address (
    address_id integer NOT NULL,
    customer_id integer NOT NULL,
    street character varying(200) NOT NULL,
    city character varying(100) NOT NULL,
    state character varying(100),
    postal_code character varying(20) NOT NULL,
    country character varying(100) DEFAULT 'Nepal'::character varying NOT NULL,
    is_default boolean DEFAULT false
);


ALTER TABLE ecommerce.address OWNER TO postgres;

--
-- Name: address_address_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.address_address_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.address_address_id_seq OWNER TO postgres;

--
-- Name: address_address_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.address_address_id_seq OWNED BY ecommerce.address.address_id;


--
-- Name: audit_log; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.audit_log (
    audit_id integer NOT NULL,
    operator character varying(50) NOT NULL,
    action character varying(60) NOT NULL,
    entity character varying(50),
    entity_id integer,
    result character varying(20) NOT NULL,
    detail jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT audit_log_result_check CHECK (((result)::text = ANY ((ARRAY['OK'::character varying, 'DENIED'::character varying, 'ERROR'::character varying, 'EVENT'::character varying])::text[])))
);


ALTER TABLE ecommerce.audit_log OWNER TO postgres;

--
-- Name: audit_log_audit_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.audit_log_audit_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.audit_log_audit_id_seq OWNER TO postgres;

--
-- Name: audit_log_audit_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.audit_log_audit_id_seq OWNED BY ecommerce.audit_log.audit_id;


--
-- Name: category; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.category (
    category_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    parent_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE ecommerce.category OWNER TO postgres;

--
-- Name: category_category_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.category_category_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.category_category_id_seq OWNER TO postgres;

--
-- Name: category_category_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.category_category_id_seq OWNED BY ecommerce.category.category_id;


--
-- Name: customer; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.customer (
    customer_id integer NOT NULL,
    first_name character varying(50) NOT NULL,
    last_name character varying(50) NOT NULL,
    email character varying(150) NOT NULL,
    phone character varying(20),
    password_hash character varying(255) NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE ecommerce.customer OWNER TO postgres;

--
-- Name: customer_customer_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.customer_customer_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.customer_customer_id_seq OWNER TO postgres;

--
-- Name: customer_customer_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.customer_customer_id_seq OWNED BY ecommerce.customer.customer_id;


--
-- Name: order_item; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.order_item (
    order_item_id integer NOT NULL,
    order_id integer NOT NULL,
    product_id integer NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(10,2) NOT NULL,
    CONSTRAINT order_item_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT order_item_unit_price_check CHECK ((unit_price >= (0)::numeric))
);


ALTER TABLE ecommerce.order_item OWNER TO postgres;

--
-- Name: order_item_order_item_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.order_item_order_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.order_item_order_item_id_seq OWNER TO postgres;

--
-- Name: order_item_order_item_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.order_item_order_item_id_seq OWNED BY ecommerce.order_item.order_item_id;


--
-- Name: orders; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.orders (
    order_id integer NOT NULL,
    customer_id integer NOT NULL,
    address_id integer,
    status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    total_amount numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_orders_total_non_negative CHECK ((total_amount >= (0)::numeric)),
    CONSTRAINT orders_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'confirmed'::character varying, 'shipped'::character varying, 'delivered'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE ecommerce.orders OWNER TO postgres;

--
-- Name: orders_order_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.orders_order_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.orders_order_id_seq OWNER TO postgres;

--
-- Name: orders_order_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.orders_order_id_seq OWNED BY ecommerce.orders.order_id;


--
-- Name: payment; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.payment (
    payment_id integer NOT NULL,
    order_id integer NOT NULL,
    method character varying(50) NOT NULL,
    status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    amount numeric(12,2) NOT NULL,
    paid_at timestamp without time zone,
    CONSTRAINT chk_payment_amount_positive CHECK ((amount > (0)::numeric)),
    CONSTRAINT payment_method_check CHECK (((method)::text = ANY ((ARRAY['credit_card'::character varying, 'debit_card'::character varying, 'paypal'::character varying, 'esewa'::character varying, 'khalti'::character varying, 'cash_on_delivery'::character varying])::text[]))),
    CONSTRAINT payment_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'refunded'::character varying])::text[])))
);


ALTER TABLE ecommerce.payment OWNER TO postgres;

--
-- Name: payment_payment_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.payment_payment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.payment_payment_id_seq OWNER TO postgres;

--
-- Name: payment_payment_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.payment_payment_id_seq OWNED BY ecommerce.payment.payment_id;


--
-- Name: product; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.product (
    product_id integer NOT NULL,
    category_id integer,
    name character varying(200) NOT NULL,
    description text,
    price numeric(10,2) NOT NULL,
    stock_qty integer DEFAULT 0 NOT NULL,
    sku character varying(100),
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT product_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT product_stock_qty_check CHECK ((stock_qty >= 0))
);


ALTER TABLE ecommerce.product OWNER TO postgres;

--
-- Name: product_product_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.product_product_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.product_product_id_seq OWNER TO postgres;

--
-- Name: product_product_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.product_product_id_seq OWNED BY ecommerce.product.product_id;


--
-- Name: review; Type: TABLE; Schema: ecommerce; Owner: postgres
--

CREATE TABLE ecommerce.review (
    review_id integer NOT NULL,
    product_id integer NOT NULL,
    customer_id integer NOT NULL,
    rating smallint NOT NULL,
    comment text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT review_rating_check CHECK (((rating >= 1) AND (rating <= 5)))
);


ALTER TABLE ecommerce.review OWNER TO postgres;

--
-- Name: review_review_id_seq; Type: SEQUENCE; Schema: ecommerce; Owner: postgres
--

CREATE SEQUENCE ecommerce.review_review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE ecommerce.review_review_id_seq OWNER TO postgres;

--
-- Name: review_review_id_seq; Type: SEQUENCE OWNED BY; Schema: ecommerce; Owner: postgres
--

ALTER SEQUENCE ecommerce.review_review_id_seq OWNED BY ecommerce.review.review_id;


--
-- Name: vw_order_summary; Type: VIEW; Schema: ecommerce; Owner: postgres
--

CREATE VIEW ecommerce.vw_order_summary AS
 SELECT o.order_id,
    (((c.first_name)::text || ' '::text) || (c.last_name)::text) AS customer_name,
    c.email,
    o.status,
    o.total_amount,
    o.created_at,
    p.method AS payment_method,
    p.status AS payment_status
   FROM ((ecommerce.orders o
     JOIN ecommerce.customer c ON ((o.customer_id = c.customer_id)))
     LEFT JOIN ecommerce.payment p ON ((o.order_id = p.order_id)));


ALTER VIEW ecommerce.vw_order_summary OWNER TO postgres;

--
-- Name: vw_product_sales; Type: VIEW; Schema: ecommerce; Owner: postgres
--

CREATE VIEW ecommerce.vw_product_sales AS
 SELECT pr.product_id,
    pr.name AS product_name,
    cat.name AS category,
    sum(oi.quantity) AS total_units_sold,
    sum(((oi.quantity)::numeric * oi.unit_price)) AS total_revenue,
    round(avg(r.rating), 2) AS avg_rating
   FROM ((((ecommerce.product pr
     JOIN ecommerce.order_item oi ON ((pr.product_id = oi.product_id)))
     JOIN ecommerce.orders o ON ((oi.order_id = o.order_id)))
     LEFT JOIN ecommerce.category cat ON ((pr.category_id = cat.category_id)))
     LEFT JOIN ecommerce.review r ON ((pr.product_id = r.product_id)))
  WHERE ((o.status)::text <> 'cancelled'::text)
  GROUP BY pr.product_id, pr.name, cat.name;


ALTER VIEW ecommerce.vw_product_sales OWNER TO postgres;

--
-- Name: address address_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.address ALTER COLUMN address_id SET DEFAULT nextval('ecommerce.address_address_id_seq'::regclass);


--
-- Name: audit_log audit_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.audit_log ALTER COLUMN audit_id SET DEFAULT nextval('ecommerce.audit_log_audit_id_seq'::regclass);


--
-- Name: category category_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.category ALTER COLUMN category_id SET DEFAULT nextval('ecommerce.category_category_id_seq'::regclass);


--
-- Name: customer customer_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.customer ALTER COLUMN customer_id SET DEFAULT nextval('ecommerce.customer_customer_id_seq'::regclass);


--
-- Name: order_item order_item_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.order_item ALTER COLUMN order_item_id SET DEFAULT nextval('ecommerce.order_item_order_item_id_seq'::regclass);


--
-- Name: orders order_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.orders ALTER COLUMN order_id SET DEFAULT nextval('ecommerce.orders_order_id_seq'::regclass);


--
-- Name: payment payment_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.payment ALTER COLUMN payment_id SET DEFAULT nextval('ecommerce.payment_payment_id_seq'::regclass);


--
-- Name: product product_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.product ALTER COLUMN product_id SET DEFAULT nextval('ecommerce.product_product_id_seq'::regclass);


--
-- Name: review review_id; Type: DEFAULT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.review ALTER COLUMN review_id SET DEFAULT nextval('ecommerce.review_review_id_seq'::regclass);


--
-- Data for Name: address; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.address (address_id, customer_id, street, city, state, postal_code, country, is_default) FROM stdin;
1	1	Putalisadak Rd	Kathmandu	\N	44600	Nepal	t
2	2	Lakeside Rd	Pokhara	\N	33700	Nepal	t
3	3	Mahendra Rd	Biratnagar	\N	56613	Nepal	t
4	4	New Road	Kathmandu	\N	44601	Nepal	t
5	5	Prithvi Hwy	Chitwan	\N	44200	Nepal	t
\.


--
-- Data for Name: audit_log; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.audit_log (audit_id, operator, action, entity, entity_id, result, detail, created_at) FROM stdin;
1	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "42P08", "reason": "inconsistent types deduced for parameter $3", "operator": "admin", "customerName": "Aarav Sharma"}	2026-11-23 17:29:42.32788
2	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:42.276Z", "ms": 52, "code": "42P08", "error": "inconsistent types deduced for parameter $3"}	2026-11-23 17:29:42.329125
3	admin	ORDER_CONFIRMED	orders	10	EVENT	{"items": [{"quantity": 2, "productId": 7}, {"quantity": 1, "productId": 8}], "total": 6800, "status": "confirmed", "orderId": 10, "operator": "admin", "paymentId": 9, "customerName": "Aarav Sharma", "paymentStatus": "completed", "transactionId": "LP-MWTU9FRE"}	2026-11-23 17:29:52.785111
4	admin	PURCHASE	orders	10	OK	{"at": "2026-11-23T22:29:52.739Z", "ms": 45, "total": 6800}	2026-11-23 17:29:52.785966
5	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "SIMULATED_ERROR", "reason": "Error simulado en medio de la operación (demostración de ATOMICIDAD)", "operator": "admin", "customerName": "Sita Thapa"}	2026-11-23 17:29:52.901315
6	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:52.897Z", "ms": 4, "code": "SIMULATED_ERROR", "error": "Error simulado en medio de la operación (demostración de ATOMICIDAD)"}	2026-11-23 17:29:52.902115
7	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.659Z", "ms": 0, "code": "VALIDATION_ERROR", "error": "Solicitud de compra inválida"}	2026-11-23 17:29:56.659941
8	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "INSUFFICIENT_STOCK", "reason": "Stock insuficiente para 'Auriculares Edicion Limitada': disponible 1, solicitado 5", "operator": "admin", "customerName": "Aarav Sharma"}	2026-11-23 17:29:56.670069
9	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.666Z", "ms": 4, "code": "INSUFFICIENT_STOCK", "error": "Stock insuficiente para 'Auriculares Edicion Limitada': disponible 1, solicitado 5"}	2026-11-23 17:29:56.670795
10	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "NOT_FOUND", "reason": "Producto 9999 no existe o está inactivo", "operator": "admin", "customerName": "Aarav Sharma"}	2026-11-23 17:29:56.675657
11	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.673Z", "ms": 3, "code": "NOT_FOUND", "error": "Producto 9999 no existe o está inactivo"}	2026-11-23 17:29:56.676107
12	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "NOT_FOUND", "reason": "Cliente 9999 no existe o está inactivo", "operator": "admin"}	2026-11-23 17:29:56.681161
13	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.678Z", "ms": 3, "code": "NOT_FOUND", "error": "Cliente 9999 no existe o está inactivo"}	2026-11-23 17:29:56.681887
14	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.684Z", "ms": 0, "code": "VALIDATION_ERROR", "error": "Solicitud de compra inválida"}	2026-11-23 17:29:56.684779
15	admin	ORDER_CONFIRMED	orders	14	EVENT	{"items": [{"quantity": 1, "productId": 11}], "total": 5000, "status": "confirmed", "orderId": 14, "operator": "admin", "paymentId": 11, "customerName": "Aarav Sharma", "paymentStatus": "completed", "transactionId": "LP-MWTU9K1C"}	2026-11-23 17:29:58.324012
17	admin	PURCHASE	orders	14	OK	{"at": "2026-11-23T22:29:56.810Z", "ms": 1515, "total": 5000}	2026-11-23 17:29:58.325466
16	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "INSUFFICIENT_STOCK", "reason": "Stock insuficiente para 'Auriculares Edicion Limitada': disponible 0, solicitado 1", "operator": "admin", "customerName": "Sita Thapa"}	2026-11-23 17:29:58.325225
18	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:29:56.812Z", "ms": 1514, "code": "INSUFFICIENT_STOCK", "error": "Stock insuficiente para 'Auriculares Edicion Limitada': disponible 0, solicitado 1"}	2026-11-23 17:29:58.327414
19	invitado	PURCHASE	orders	\N	DENIED	{"at": "2026-11-23T22:30:01.117Z", "reason": "rol sin permiso", "request": {"items": [{"quantity": 1, "productId": 6}], "customerId": 4, "paymentMethod": "cash_on_delivery"}}	2026-11-23 17:30:01.11788
20	vendedor	PURCHASE	orders	\N	DENIED	{"at": "2026-11-23T22:30:01.121Z", "reason": "límite por compra excedido"}	2026-11-23 17:30:01.121433
21	vendedor	ORDER_CONFIRMED	orders	16	EVENT	{"items": [{"quantity": 1, "productId": 6}], "total": 1800, "status": "confirmed", "orderId": 16, "operator": "vendedor", "paymentId": 12, "customerName": "Priya Karki", "paymentStatus": "pending", "transactionId": null}	2026-11-23 17:30:01.131418
22	vendedor	PURCHASE	orders	16	OK	{"at": "2026-11-23T22:30:01.124Z", "ms": 9, "total": 1800}	2026-11-23 17:30:01.1409
23	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "PAYMENT_FAILED", "reason": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION", "operator": "admin", "customerName": "Roshan Shrestha"}	2026-11-23 17:30:44.20931
24	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:30:44.197Z", "ms": 13, "code": "PAYMENT_FAILED", "error": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION"}	2026-11-23 17:30:44.21016
25	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "PAYMENT_FAILED", "reason": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION", "operator": "admin", "customerName": "Roshan Shrestha"}	2026-11-23 17:30:44.221276
26	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:30:44.213Z", "ms": 8, "code": "PAYMENT_FAILED", "error": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION"}	2026-11-23 17:30:44.222142
27	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "PAYMENT_FAILED", "reason": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION", "operator": "admin", "customerName": "Roshan Shrestha"}	2026-11-23 17:30:44.238645
28	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:30:44.231Z", "ms": 8, "code": "PAYMENT_FAILED", "error": "Proveedor rechazó/falló: HTTP 500 SYSTEM_MALFUNCTION"}	2026-11-23 17:30:44.239283
29	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "CIRCUIT_OPEN", "reason": "Circuit Breaker ABIERTO: servicio de pagos suspendido temporalmente. Reintente en 8 s.", "operator": "admin", "customerName": "Roshan Shrestha"}	2026-11-23 17:30:44.250032
30	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:30:44.246Z", "ms": 4, "code": "CIRCUIT_OPEN", "error": "Circuit Breaker ABIERTO: servicio de pagos suspendido temporalmente. Reintente en 8 s."}	2026-11-23 17:30:44.250688
31	admin	ORDER_CONFIRMED	orders	21	EVENT	{"items": [{"quantity": 2, "productId": 5}], "total": 2400, "status": "confirmed", "orderId": 21, "operator": "admin", "paymentId": 13, "customerName": "Bikram KC", "paymentStatus": "completed", "transactionId": "LP-MWTUANNQ"}	2026-11-23 17:30:49.673534
32	admin	PURCHASE	orders	21	OK	{"at": "2026-11-23T22:30:49.666Z", "ms": 7, "total": 2400}	2026-11-23 17:30:49.674016
33	admin	ORDER_CONFIRMED	orders	22	EVENT	{"items": [{"quantity": 1, "productId": 9}], "total": 12000, "status": "confirmed", "orderId": 22, "operator": "admin", "paymentId": 14, "customerName": "Priya Karki", "paymentStatus": "completed", "transactionId": "LP-MWTUDP71"}	2026-11-23 17:33:11.636382
34	admin	PURCHASE	orders	22	OK	{"at": "2026-11-23T22:33:11.597Z", "ms": 40, "total": 12000}	2026-11-23 17:33:11.637731
35	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "SIMULATED_ERROR", "reason": "Error simulado en medio de la operación (demostración de ATOMICIDAD)", "operator": "admin", "customerName": "Priya Karki"}	2026-11-23 17:33:12.898702
36	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:33:12.890Z", "ms": 9, "code": "SIMULATED_ERROR", "error": "Error simulado en medio de la operación (demostración de ATOMICIDAD)"}	2026-11-23 17:33:12.899453
37	invitado	PURCHASE	orders	\N	DENIED	{"at": "2026-11-23T22:33:14.190Z", "reason": "rol sin permiso", "request": {"items": [{"quantity": 1, "productId": 9}], "customerId": 4, "paymentMethod": "debit_card", "simulateError": false}}	2026-11-23 17:33:14.190489
38	admin	ORDER_CONFIRMED	orders	24	EVENT	{"items": [{"quantity": 2, "productId": 7}, {"quantity": 1, "productId": 8}], "total": 6800, "status": "confirmed", "orderId": 24, "operator": "admin", "paymentId": 16, "customerName": "Aarav Sharma", "paymentStatus": "completed", "transactionId": "LP-MWTUIYTC"}	2026-11-23 17:37:17.381953
39	admin	PURCHASE	orders	24	OK	{"at": "2026-11-23T22:37:17.366Z", "ms": 15, "total": 6800}	2026-11-23 17:37:17.382967
40	admin	ORDER_FAILED	orders	\N	EVENT	{"code": "SIMULATED_ERROR", "reason": "Error simulado en medio de la operación (demostración de ATOMICIDAD)", "operator": "admin", "customerName": "Sita Thapa"}	2026-11-23 17:37:17.504721
41	admin	PURCHASE	orders	\N	ERROR	{"at": "2026-11-23T22:37:17.500Z", "ms": 5, "code": "SIMULATED_ERROR", "error": "Error simulado en medio de la operación (demostración de ATOMICIDAD)"}	2026-11-23 17:37:17.505638
\.


--
-- Data for Name: category; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.category (category_id, name, description, parent_id, created_at) FROM stdin;
1	Electronics	Electronic gadgets and accessories	\N	2026-11-23 17:29:37.106313
2	Clothing	Men and Women clothing	\N	2026-11-23 17:29:37.106313
3	Books	Academic and fiction books	\N	2026-11-23 17:29:37.106313
4	Home & Garden	Furniture and home accessories	\N	2026-11-23 17:29:37.106313
5	Smartphones	Mobile phones and accessories	1	2026-11-23 17:29:37.110605
6	Laptops	Portable computers	1	2026-11-23 17:29:37.110605
7	Men Clothing	Clothing for men	2	2026-11-23 17:29:37.110605
8	Women Clothing	Clothing for women	2	2026-11-23 17:29:37.110605
\.


--
-- Data for Name: customer; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.customer (customer_id, first_name, last_name, email, phone, password_hash, is_active, created_at) FROM stdin;
1	Aarav	Sharma	aarav@example.com	9801000001	hashed_pw_1	t	2026-11-23 17:29:37.112935
2	Sita	Thapa	sita@example.com	9802000002	hashed_pw_2	t	2026-11-23 17:29:37.112935
3	Bikram	KC	bikram@example.com	9803000003	hashed_pw_3	t	2026-11-23 17:29:37.112935
4	Priya	Karki	priya@example.com	9804000004	hashed_pw_4	t	2026-11-23 17:29:37.112935
5	Roshan	Shrestha	roshan@example.com	9805000005	hashed_pw_5	t	2026-11-23 17:29:37.112935
\.


--
-- Data for Name: order_item; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.order_item (order_item_id, order_id, product_id, quantity, unit_price) FROM stdin;
1	1	1	1	45000.00
2	1	5	1	1200.00
3	2	2	1	120000.00
4	2	5	1	1200.00
5	3	3	1	95000.00
6	3	8	1	1800.00
7	4	6	2	1800.00
8	4	8	2	1800.00
9	4	5	1	1200.00
10	5	7	1	2500.00
11	5	8	1	1800.00
12	6	4	1	75000.00
13	7	9	1	12000.00
14	7	10	1	8500.00
15	7	5	1	1200.00
16	7	6	1	1800.00
17	8	3	1	95000.00
20	10	7	2	2500.00
21	10	8	1	1800.00
25	14	11	1	5000.00
26	16	6	1	1800.00
31	21	5	2	1200.00
32	22	9	1	12000.00
34	24	7	2	2500.00
35	24	8	1	1800.00
\.


--
-- Data for Name: orders; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.orders (order_id, customer_id, address_id, status, total_amount, created_at, updated_at) FROM stdin;
1	1	1	delivered	46200.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
2	2	2	shipped	121200.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
3	3	3	confirmed	96200.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
4	4	4	pending	10300.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
5	5	5	delivered	3600.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
6	1	1	cancelled	75000.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
7	2	2	delivered	13500.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
8	3	3	shipped	24500.00	2026-11-23 17:29:37.121107	2026-11-23 17:29:37.121107
10	1	1	confirmed	6800.00	2026-11-23 17:29:52.740594	2026-11-23 17:29:52.740594
14	1	1	confirmed	5000.00	2026-11-23 17:29:56.811141	2026-11-23 17:29:56.811141
16	4	4	confirmed	1800.00	2026-11-23 17:30:01.124215	2026-11-23 17:30:01.124215
21	3	3	confirmed	2400.00	2026-11-23 17:30:49.666855	2026-11-23 17:30:49.666855
22	4	4	confirmed	12000.00	2026-11-23 17:33:11.597601	2026-11-23 17:33:11.597601
24	1	1	confirmed	6800.00	2026-11-23 17:37:17.367314	2026-11-23 17:37:17.367314
\.


--
-- Data for Name: payment; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.payment (payment_id, order_id, method, status, amount, paid_at) FROM stdin;
1	1	esewa	completed	46200.00	2024-11-10 10:30:00
2	2	credit_card	completed	121200.00	2024-11-15 14:00:00
3	3	khalti	completed	96200.00	2024-11-20 09:45:00
4	4	cash_on_delivery	pending	10300.00	\N
5	5	paypal	completed	3600.00	2024-11-22 16:20:00
6	6	khalti	refunded	75000.00	2024-11-23 11:00:00
7	7	esewa	completed	13500.00	2024-11-25 13:15:00
8	8	credit_card	completed	24500.00	2024-11-28 08:00:00
9	10	credit_card	completed	6800.00	2026-11-23 17:29:52.740594
11	14	credit_card	completed	5000.00	2026-11-23 17:29:56.811141
12	16	cash_on_delivery	pending	1800.00	\N
13	21	paypal	completed	2400.00	2026-11-23 17:30:49.666855
14	22	debit_card	completed	12000.00	2026-11-23 17:33:11.597601
16	24	credit_card	completed	6800.00	2026-11-23 17:37:17.367314
\.


--
-- Data for Name: product; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.product (product_id, category_id, name, description, price, stock_qty, sku, is_active, created_at) FROM stdin;
1	5	Samsung Galaxy A54	6.4" FHD+ display, 5000mAh battery	45000.00	30	SAMS-A54-001	t	2026-11-23 17:29:37.120142
2	5	iPhone 15	Apple iPhone 15, 128GB, Black	120000.00	15	APPL-IP15-001	t	2026-11-23 17:29:37.120142
3	6	HP Pavilion 15	Intel i5, 8GB RAM, 512GB SSD	95000.00	20	HP-PAV15-001	t	2026-11-23 17:29:37.120142
4	6	Lenovo IdeaPad 3	Ryzen 5, 8GB RAM, 256GB SSD	75000.00	25	LEN-ID3-001	t	2026-11-23 17:29:37.120142
10	4	Bookshelf 5-tier	Wooden bookshelf, 180cm tall	8500.00	15	HG-BSH-001	t	2026-11-23 17:29:37.120142
11	1	Auriculares Edicion Limitada	Producto con 1 unidad para la prueba de concurrencia	5000.00	0	DEMO-LAST-001	t	2026-11-23 17:29:37.187447
6	8	Women Kurti Set	Ethnic kurti, various sizes	1800.00	79	CLO-KUR-001	t	2026-11-23 17:29:37.120142
5	7	Cotton Polo Shirt	Premium cotton, S/M/L/XL	1200.00	98	CLO-POLO-001	t	2026-11-23 17:29:37.120142
9	4	Office Chair	Ergonomic mesh chair with lumbar support	12000.00	9	HG-CHR-001	t	2026-11-23 17:29:37.120142
7	3	Database Systems	Elmasri & Navathe, 7th Edition	2500.00	36	BK-DB-001	t	2026-11-23 17:29:37.120142
8	3	Clean Code	Robert C. Martin - Programming guide	1800.00	33	BK-CC-001	t	2026-11-23 17:29:37.120142
\.


--
-- Data for Name: review; Type: TABLE DATA; Schema: ecommerce; Owner: postgres
--

COPY ecommerce.review (review_id, product_id, customer_id, rating, comment, created_at) FROM stdin;
1	1	1	5	Excellent phone, great battery life!	2026-11-23 17:29:37.123714
2	2	2	4	Great phone but quite expensive.	2026-11-23 17:29:37.123714
3	3	3	5	Runs smoothly, highly recommended.	2026-11-23 17:29:37.123714
4	7	5	5	Best database textbook for students!	2026-11-23 17:29:37.123714
5	8	1	4	Very insightful book on clean coding.	2026-11-23 17:29:37.123714
\.


--
-- Name: address_address_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.address_address_id_seq', 5, true);


--
-- Name: audit_log_audit_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.audit_log_audit_id_seq', 41, true);


--
-- Name: category_category_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.category_category_id_seq', 8, true);


--
-- Name: customer_customer_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.customer_customer_id_seq', 5, true);


--
-- Name: order_item_order_item_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.order_item_order_item_id_seq', 36, true);


--
-- Name: orders_order_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.orders_order_id_seq', 25, true);


--
-- Name: payment_payment_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.payment_payment_id_seq', 17, true);


--
-- Name: product_product_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.product_product_id_seq', 15, true);


--
-- Name: review_review_id_seq; Type: SEQUENCE SET; Schema: ecommerce; Owner: postgres
--

SELECT pg_catalog.setval('ecommerce.review_review_id_seq', 5, true);


--
-- Name: address address_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.address
    ADD CONSTRAINT address_pkey PRIMARY KEY (address_id);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (audit_id);


--
-- Name: category category_name_key; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.category
    ADD CONSTRAINT category_name_key UNIQUE (name);


--
-- Name: category category_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.category
    ADD CONSTRAINT category_pkey PRIMARY KEY (category_id);


--
-- Name: customer customer_email_key; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.customer
    ADD CONSTRAINT customer_email_key UNIQUE (email);


--
-- Name: customer customer_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.customer
    ADD CONSTRAINT customer_pkey PRIMARY KEY (customer_id);


--
-- Name: order_item order_item_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.order_item
    ADD CONSTRAINT order_item_pkey PRIMARY KEY (order_item_id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (order_id);


--
-- Name: payment payment_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.payment
    ADD CONSTRAINT payment_pkey PRIMARY KEY (payment_id);


--
-- Name: product product_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.product
    ADD CONSTRAINT product_pkey PRIMARY KEY (product_id);


--
-- Name: product product_sku_key; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.product
    ADD CONSTRAINT product_sku_key UNIQUE (sku);


--
-- Name: review review_pkey; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.review
    ADD CONSTRAINT review_pkey PRIMARY KEY (review_id);


--
-- Name: review review_product_id_customer_id_key; Type: CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.review
    ADD CONSTRAINT review_product_id_customer_id_key UNIQUE (product_id, customer_id);


--
-- Name: idx_audit_created; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_audit_created ON ecommerce.audit_log USING btree (created_at DESC);


--
-- Name: idx_order_customer; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_order_customer ON ecommerce.orders USING btree (customer_id);


--
-- Name: idx_order_item_order; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_order_item_order ON ecommerce.order_item USING btree (order_id);


--
-- Name: idx_order_item_product; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_order_item_product ON ecommerce.order_item USING btree (product_id);


--
-- Name: idx_order_status; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_order_status ON ecommerce.orders USING btree (status);


--
-- Name: idx_payment_order; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_payment_order ON ecommerce.payment USING btree (order_id);


--
-- Name: idx_product_category; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_product_category ON ecommerce.product USING btree (category_id);


--
-- Name: idx_review_product; Type: INDEX; Schema: ecommerce; Owner: postgres
--

CREATE INDEX idx_review_product ON ecommerce.review USING btree (product_id);


--
-- Name: orders trg_reduce_stock; Type: TRIGGER; Schema: ecommerce; Owner: postgres
--

CREATE TRIGGER trg_reduce_stock AFTER UPDATE ON ecommerce.orders FOR EACH ROW EXECUTE FUNCTION ecommerce.fn_reduce_stock();


--
-- Name: order_item trg_update_order_total; Type: TRIGGER; Schema: ecommerce; Owner: postgres
--

CREATE TRIGGER trg_update_order_total AFTER INSERT OR UPDATE ON ecommerce.order_item FOR EACH ROW EXECUTE FUNCTION ecommerce.fn_recalculate_order_total();


--
-- Name: address address_customer_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.address
    ADD CONSTRAINT address_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES ecommerce.customer(customer_id) ON DELETE CASCADE;


--
-- Name: category category_parent_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.category
    ADD CONSTRAINT category_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES ecommerce.category(category_id) ON DELETE SET NULL;


--
-- Name: order_item order_item_order_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.order_item
    ADD CONSTRAINT order_item_order_id_fkey FOREIGN KEY (order_id) REFERENCES ecommerce.orders(order_id) ON DELETE CASCADE;


--
-- Name: order_item order_item_product_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.order_item
    ADD CONSTRAINT order_item_product_id_fkey FOREIGN KEY (product_id) REFERENCES ecommerce.product(product_id);


--
-- Name: orders orders_address_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.orders
    ADD CONSTRAINT orders_address_id_fkey FOREIGN KEY (address_id) REFERENCES ecommerce.address(address_id);


--
-- Name: orders orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.orders
    ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES ecommerce.customer(customer_id);


--
-- Name: payment payment_order_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.payment
    ADD CONSTRAINT payment_order_id_fkey FOREIGN KEY (order_id) REFERENCES ecommerce.orders(order_id);


--
-- Name: product product_category_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.product
    ADD CONSTRAINT product_category_id_fkey FOREIGN KEY (category_id) REFERENCES ecommerce.category(category_id) ON DELETE SET NULL;


--
-- Name: review review_customer_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.review
    ADD CONSTRAINT review_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES ecommerce.customer(customer_id) ON DELETE CASCADE;


--
-- Name: review review_product_id_fkey; Type: FK CONSTRAINT; Schema: ecommerce; Owner: postgres
--

ALTER TABLE ONLY ecommerce.review
    ADD CONSTRAINT review_product_id_fkey FOREIGN KEY (product_id) REFERENCES ecommerce.product(product_id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 4cLSUUIzZBbBj4QaRLlxAh6AzK7LGsYk1huF2Kw2naiVw6R89H8GOJB6oE3xOLR

