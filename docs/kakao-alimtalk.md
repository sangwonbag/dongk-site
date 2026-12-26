# 동경바닥재 카카오 알림톡

동경바닥재 비즈니스 채널의 기본형 알림톡 4종이다. 고객용에는 관리자 링크를 넣지 않는다. 아래 문구는 심사용 초안이며 채널 연동과 템플릿 승인 후 발송할 수 있다. 고객의 연락처는 아래 기준을 따르며 관리자는 별도로 지정한다. 사이트의 이메일과 푸시는 별도로 유지된다.

## 견적 접수 · 고객용

`SOLAPI_QUOTE_CUSTOMER`

```text
[동경바닥재] 견적문의 접수 안내

홈페이지에서 신청하신 견적문의가 접수되었습니다.
접수번호  #{접수번호}

담당자가 문의 내용을 확인한 뒤 남겨 주신 연락처로 연락드리겠습니다.
```

## 견적 접수 · 관리자용

`SOLAPI_QUOTE_ADMIN`

```text
[동경바닥재] 신규 견적문의

홈페이지에 새 견적문의가 접수되었습니다.
접수번호  #{접수번호}

담당자는 관리자 화면에서 문의 내용을 확인해 주세요.
```

웹 링크 버튼 **견적문의 확인**의 모바일·PC 주소는 모두 `https://dkfloor.co.kr/admin/inquiries?id=#{상세ID}`로 설정한다.

## 결제 완료 · 고객용

`SOLAPI_PAID_CUSTOMER`

```text
[동경바닥재] 결제 완료 안내

주문하신 자재의 결제가 확인되었습니다.
주문번호  #{주문번호}
결제금액  #{결제금액}원
```

## 결제 완료 · 관리자용

`SOLAPI_PAID_ADMIN`

```text
[동경바닥재] 결제 확인

아래 주문의 결제가 완료되었습니다.
주문번호  #{주문번호}
결제금액  #{결제금액}원

담당자는 관리자 화면에서 주문 내용을 확인해 주세요.
```

웹 링크 버튼 **주문내역 확인**의 모바일·PC 주소는 모두 `https://dkfloor.co.kr/admin/orders?highlight=#{상세ID}`로 설정한다.

심사 예시에는 가상 값만 쓴다. 접수번호는 EST-ABCD0123, 주문번호는 DK-20261226-0001, 결제금액은 275,000, 상세ID는 abcd0123-1234-4123-8123-123456789abc를 쓸 수 있다. 접수번호는 견적 UUID 첫 8자리의 대문자 표기 앞에 EST-를 붙인 안내용 번호다. 관리자 버튼은 전체 UUID를 사용하며 로그인과 관리자 권한이 필요하다.

## 연결과 활성화

1. [솔라피 콘솔](https://console.solapi.com/)에서 동경바닥재 카카오 비즈니스 채널의 관리자 인증을 완료하고 4종을 별도로 등록한다. 승인된 문구와 버튼의 변수 이름을 확인한다. [솔라피 알림톡 안내](https://solapi.com/guides/kakao-ata-guide)를 참고한다.
2. Supabase의 Edge Functions Secrets에 `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_PF_ID`와 위의 네 이름에 해당하는 승인된 템플릿 ID를 저장한다. 각 템플릿 ID는 서로 달라야 한다. 키와 휴대폰 번호는 소스나 클라이언트 환경변수에 넣지 않는다.
3. 새 환경에서는 관리자 이메일 대기열 마이그레이션에 이어 알림톡 마이그레이션을 적용한다. `dk-alimtalk`의 진입점은 `index.mjs`이며 동일 폴더의 `solapi-alimtalk.mjs`를 함께 배포한다. 함수는 DB가 발급한 45초 한정 일회용 토큰을 자체 검증한다. 서비스 역할만 작업을 가져오고 결과를 기록할 수 있다.
4. 비공개 `dk_notifications.alimtalk_settings`의 `project_url`은 이 함수가 배포된 Supabase 프로젝트의 기본 URL이고, `admin_phones`는 승인된 관리자 휴대폰 번호 배열이다. 국내 010 번호를 숫자만 입력한다. 관리자와 고객 수신처, 승인된 템플릿, 요금과 잔액, 고객 안내 문구를 확인한 후 아래 SQL로 켠다. 활성화 전 사건은 수집하지 않는다.

```sql
update dk_notifications.alimtalk_settings
   set enabled_since = clock_timestamp(), token_hash = null
 where singleton and enabled_since is null;
```

## 수신 번호와 금액

- 견적 접수와 그 견적을 전환한 주문은 견적에 남긴 연락처를 사용한다. 담당자가 견적을 주문으로 전환한 경우에도 담당자 계정으로 고객용 알림을 보내지 않는다.
- 일반 주문은 구매자 회원 정보의 휴대폰 번호를 쓴다. 배송지 연락처는 결제 알림에 사용하지 않는다. 유효한 고객 휴대폰이 없으면 관리자에게만 보낸다.
- 결제 완료 금액은 관리자 화면의 최종 청구액을 따른다. 원주문 금액에 추가금을 더하고 할인을 뺀다. 정산 정보가 깨졌거나 금액을 확정할 수 없으면 발송을 보류한다.
- 알림톡 대기열과 결제 수신자·금액 마이그레이션을 모두 적용한 뒤 함수 소유자로 `tests/alimtalk-routing.sql`을 실행한다. 가상 데이터로 대상과 금액을 대조한 뒤 롤백하며 발송 요청은 만들지 않는다.

## 확인과 중지

- `node --test tests/*alimtalk.test.mjs`로 외부 통신 없이 검증한다. 실제 수신 확인은 승인된 테스트 번호로 견적 1건과 결제 1건을 검증하고 양쪽의 수신 결과와 관리자 버튼을 확인한다.
- 일반 상담, 미입금 주문, 부분 입금은 발송하지 않는다. 수동 입금 확인을 포함해 주문이 처음 `paid`가 될 때 처리한다. 결제기관 승인이나 은행 입금 조회는 별도의 연동 대상이다.
- 국내 010 번호만 발송한다. 견적 고객은 같은 번호당 15분에 3건, 견적 알림 전체는 한 시간에 접수 60건까지 처리한다. 제한은 견적 저장에 영향을 주지 않는다. 결제 알림은 이 제한에 포함되지 않는다.
- `accepted`는 솔라피 접수 상태다. 도착 여부는 솔라피에서 메시지 ID나 발송 식별자 `customFields.requestId`로 확인한다. 접수 전 요청 제한이 확인된 경우만 최대 세 번까지 시도한다. 응답 불명은 `unknown`으로 보류한다. SMS 대체 발송은 꺼져 있다.
- 1분마다 미처리 건을 확인한다. 대기 30분 초과, 취소 또는 번호 변경 건은 건너뛴다. 아래 중지 SQL은 다음 작업부터 적용되며 이미 솔라피로 넘어간 건은 취소하지 않는다.

```sql
select kind, audience, status, result_code, count(*)
from dk_notifications.alimtalk_outbox
where created_at >= now()-interval '24 hours'
group by kind, audience, status, result_code;

update dk_notifications.alimtalk_settings
   set enabled_since = null, token_hash = null
 where singleton;
```
