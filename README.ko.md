[English](README.md)

# pi-daybreak

[Pi](https://pi.dev/) 세션마다 OpenAI Daybreak 모드를 따로 선택하는 확장입니다.
같은 프로젝트에서 한 세션은 Blue를, 다른 세션은 표준 보호 설정을 요청할 수 있습니다.
선택은 Pi 세션 기록에 저장하며 `~/.pi/agent/daybreak.json`을 읽거나 쓰지 않습니다.

## 설치

[pi-daybreak-param](https://github.com/MercuriusDream/pi-daybreak-param)을
사용 중이라면 먼저 `pi config`에서 비활성화하세요. 두 확장이 같은 명령과
요청 필드를 사용합니다.

터미널에서 다음 명령으로 [npm 패키지](https://www.npmjs.com/package/pi-daybreak)를
설치하세요.

```bash
pi install npm:pi-daybreak
```

이미 열려 있는 Pi 세션에서는 `/reload`를 실행하세요. 그런 다음 `/daybreak on`으로
현재 세션에서 Blue를 선택하고 `/daybreak status`로 `daybreak_blue`를 확인하세요.
`/new`로 새 세션을 열면 이전 선택과 관계없이 `default`로 시작합니다.

### 특정 버전 설치

npm 패키지 버전을 고정하려면 패키지 이름 뒤에 버전을 붙이세요.

```bash
pi install npm:pi-daybreak@0.1.1
```

### 설치 없이 사용

Pi 설정에 패키지를 추가하지 않고 이번 실행에서만 사용하려면 `-e`를 지정하세요.

```bash
pi -e npm:pi-daybreak
```

### GitHub에서 설치

npm 대신 GitHub의 기본 브랜치에서 설치하려면 Git을 설치한 뒤 다음 명령을
실행하세요.

```bash
pi install git:github.com/nonetype/pi-daybreak
```

특정 [릴리즈](https://github.com/nonetype/pi-daybreak/releases)로 고정하려면
저장소 주소 뒤에 태그를 붙이세요.

```bash
pi install git:github.com/nonetype/pi-daybreak@v0.1.1
```

## 세션별 모드 선택

`/daybreak`로 메뉴를 열거나 다음 명령을 입력하세요. Esc로 메뉴를 닫으면
현재 선택을 유지합니다.

| 명령 | 동작 |
| --- | --- |
| `/daybreak on` 또는 `/daybreak daybreak_blue` | `daybreak_blue` 요청 |
| `/daybreak daybreak_red` | `daybreak_red` 요청 |
| `/daybreak off` 또는 `/daybreak standard` | 표준 보호 설정인 `standard` 요청 |
| `/daybreak default` | 확장이 요청을 변경하지 않음 |
| `/daybreak status` | 요청을 보내지 않고 현재 선택 확인 |

`off`와 `default`는 다릅니다. `off`는 `standard`를 명시합니다. `default`는
다른 확장이나 모델이 지정한 값을 그대로 둡니다. 기존 값이 없다면 서비스의
기본 동작을 따릅니다.

*   `/resume`과 `/reload`는 활성 분기에 마지막으로 저장한 모드를 복원합니다.
*   `/tree`로 이동하면 해당 분기의 선택을 따릅니다. `/fork`와 `/clone`은
    복사한 기록에 포함된 선택을 물려받고 이후에는 독립적으로 변경합니다.
*   Pi는 첫 대화 메시지부터 세션 파일을 만듭니다. 그 전이나 `--no-session`을
    사용할 때는 선택이 메모리에만 남습니다.

저장된 선택을 바꾸지 않고 시작할 때만 모드를 지정할 수도 있습니다.

```bash
pi --daybreak-cyber daybreak_blue
```

이 옵션은 `default`, `standard`, `daybreak_blue`, `daybreak_red`를 받습니다.
명령으로 모드를 선택하거나 확장을 다시 로드하거나 다른 세션으로 전환하면
임시 선택이 끝납니다.

## 적용 범위

Pi의 `openai` 공급자에서 `openai-responses` API와 기본 주소
`https://api.openai.com/v1`을 사용하는 요청에만 `access_programs.cyber`를
설정합니다. `openai-codex`, 프록시, 다른 공급자에서는 선택이 비활성화됩니다.

하단 상태 표시줄은 요청한 모드를 보여 줍니다. 실제 사용 권한과 모델 호환성은
[OpenAI Daybreak 정책](https://developers.openai.com/api/docs/guides/daybreak)에
따릅니다. 확장은 거절된 요청을 다른 모드로 다시 보내지 않습니다.

## 업데이트 및 제거

설치 방법에 맞는 명령을 사용하세요. npm 패키지 버전이나 Git 태그를 고정하면
업데이트해도 해당 버전을 유지합니다.

| 설치 방법 | 업데이트 | 제거 |
| --- | --- | --- |
| npm | `pi update npm:pi-daybreak` | `pi remove npm:pi-daybreak` |
| GitHub | `pi update git:github.com/nonetype/pi-daybreak` | `pi remove git:github.com/nonetype/pi-daybreak` |

업데이트하거나 제거한 뒤에는 열려 있는 Pi 세션에서 `/reload`를 실행하세요.

## 개발 및 검증

저장소를 복제했다면 루트 디렉터리에서 로컬 소스를 바로 실행할 수 있습니다.

```bash
pi -e ./src/index.ts
```

로컬 변경 사항을 여러 세션에서 사용하려면 같은 디렉터리에서 설치하세요.

```bash
pi install "${PWD}"
```

Pi 1.11.0과 Node.js 26에서 검증했습니다. 개발 의존성을 설치하고 타입 검사와
통합 테스트를 실행하려면 다음 명령을 사용하세요.

```bash
npm ci
npm run typecheck
npm test
```

[통합 테스트](tests/daybreak.test.ts)는 Pi SDK로 세션을 만들고 HTTP 전송을
모의 처리해 요청 본문과 세션 복원을 확인합니다. 실제 API 키는 필요하지 않습니다.
