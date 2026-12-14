FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q test
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B package
FROM eclipse-temurin:21-jre
COPY --from=build /app/target/ledger-1.0.0.jar /ledger.jar
USER 10001
ENTRYPOINT ["java","-jar","/ledger.jar"]
